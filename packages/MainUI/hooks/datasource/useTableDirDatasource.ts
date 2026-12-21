/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { useTabContext } from "@/contexts/tab";
import { logger } from "@/utils/logger";
import { registerOptionsFetcher } from "@/utils/processes/definition/selectorFetchers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { buildPayloadByInputName, getTabKeyNames } from "@/utils";
import { FieldName, type ProcessSelectorContext, type UseTableDirDatasourceParams } from "../types";
import useFormParent from "../useFormParent";
import type { Field, EntityValue, Tab } from "@workspaceui/api-client/src/api/types";
import { useUserStore } from "@/stores/userStore";
import {
  REFERENCE_IDS,
  PRODUCT_SELECTOR_DEFAULTS,
  TABLEDIR_SELECTOR_DEFAULTS,
  INVOICE_FIELD_MAPPINGS,
  COMBO_TABLE_DATASOURCE,
  COMBO_TABLE_SELECTOR_DEFAULTS,
  SELECTOR_MIN_SEARCH_CHARS,
} from "./constants";
import { transformValueToClassicFormat } from "@/utils/datasourceUtils";
import { isBelowSearchThreshold, isSearchSelectorDatasource } from "@/utils/selectorUtils";
import { deriveStandardInputName } from "@/utils/form/extensionFieldUtils";
import { datasource } from "@workspaceui/api-client/src/api/datasource";
import { getPageRange, isRestartedPage } from "@/utils/table/datasourcePaging";
const FALLBACK_RESULT: Record<string, EntityValue> = {} as Record<string, EntityValue>;

const SAFE_AD_FIELD_PATTERN = /^inpad[A-Z]/;
const INP_FIELD_PATTERN = /^inp/;
const PROCESS_PARAM_KEY_PATTERN = /^[a-z]\w*$/;
const HQL_PARAM_PATTERN = /@([^@]+)@/g;

// Process selector overlay keys (mirror Classic's pickList payload).
const PROCESS_META_KEY_PROCESS_ID = "_processDefinitionId";
const PROCESS_META_KEY_SELECTOR_FIELD_ID = "_selectorFieldId";
const PROCESS_META_KEY_COLUMN_NAME = "columnName";
const PROCESS_META_KEY_IS_SELECTOR_ITEM = "IsSelectorItem";
const PROCESS_PARAM_AD_ORG_ID = "ad_org_id";
const PROCESS_META_KEY_ORG = "_org";
const PROCESS_META_KEY_INP_AD_ORG_ID = "inpadOrgId";
// Asks the server to filter by the organizations the role can read, instead of by the tree of `_org`.
const PROCESS_META_KEY_CALCULATE_ORGS = "_calculateOrgs";
// Mirrors backend Constants.SELECTOR_DEFINITION_PROPERTY. Sending this id is what
// makes SelectorDataSourceFilter load the OBUISEL selector and apply its HQL
// where clause; without it the filter is a no-op and the combo returns no rows.
const SELECTOR_META_KEY_DEFINITION_ID = "_selectorDefinitionId";

/**
 * Returns true when the value is a non-empty primitive worth forwarding as the
 * org context. Mirrors Classic's behavior of omitting `_org` when the form has
 * no `ad_org_id` value yet.
 */
const hasUsableOrgValue = (value: unknown): boolean => {
  if (value === undefined || value === null) return false;
  if (typeof value === "string" && value === "") return false;
  return true;
};

/**
 * What Classic sends of the record a process was opened from: its values by input name (`inpadOrgId`) and its id by
 * the name of its key column (`Fin_Financial_Account_ID`), which some filters read. Any other key is left out, as the
 * server could take it for a property of the entity of the selector.
 *
 * @param recordValues - Values of the record by input name; none when the process was opened without a record
 * @param tab - Tab of the record
 */
export const buildSelectorRecordValues = (
  recordValues: Record<string, unknown> = {},
  tab?: Tab
): Record<string, unknown> => {
  const context = Object.fromEntries(Object.entries(recordValues).filter(([key]) => INP_FIELD_PATTERN.test(key)));
  if (!tab) return context;
  const { keyColumnName, inpKeyName } = getTabKeyNames(tab);
  const recordId = recordValues[inpKeyName] ?? recordValues.id;
  return recordId ? { ...context, [keyColumnName]: recordId } : context;
};

/** The values of the record the process was opened from, in the format of the request. */
const buildRecordContext = (recordValues: Record<string, unknown> = {}): Record<string, unknown> =>
  Object.fromEntries(Object.entries(recordValues).map(([key, value]) => [key, transformValueToClassicFormat(value)]));

/**
 * Organization parameters of the request, as Classic: the organization of the record and, only when there is none,
 * the `ad_org_id` parameter of the process. With several records selected there is no single organization to filter
 * by, so the server uses the ones the role can read.
 */
const buildOrgParams = ({ values, recordValues, hasMultipleRecords }: ProcessSelectorContext) => {
  const recordOrgId = recordValues?.[PROCESS_META_KEY_INP_AD_ORG_ID];
  const hasRecordOrg = hasUsableOrgValue(recordOrgId);
  const orgId = hasRecordOrg ? recordOrgId : values[PROCESS_PARAM_AD_ORG_ID];
  if (!hasUsableOrgValue(orgId)) return {};
  if (hasRecordOrg && hasMultipleRecords) {
    return {
      [PROCESS_META_KEY_INP_AD_ORG_ID]: orgId,
      // Drops the `_org` the rest of the request may carry: the server would give it priority.
      [PROCESS_META_KEY_ORG]: undefined,
      [PROCESS_META_KEY_CALCULATE_ORGS]: true,
    };
  }
  return { [PROCESS_META_KEY_INP_AD_ORG_ID]: orgId, [PROCESS_META_KEY_ORG]: orgId };
};

/**
 * Builds the Process-Modal selector overlay merged on top of the standard
 * request body when the hook is fed an explicit `ProcessSelectorContext`.
 *
 * The overlay carries everything Classic injects from
 * `OBSelectorItem.prepareDSRequest`:
 *   - The values of the record the process was opened from (`inp*` keys and its
 *     id by the name of its key column). They always come from the record, so the options do not change when the user
 *     changes a parameter with the same meaning (ETC-95).
 *   - Raw process parameter keys (e.g. `payment_method`, `received_in`).
 *   - Meta keys (`_processDefinitionId`, `_selectorFieldId`, `columnName`,
 *     `IsSelectorItem`).
 *   - Organization parameters (see `buildOrgParams`).
 *
 * Without this overlay, server-side `SelectorDataSourceFilter` cannot resolve
 * the parameter's validation rule or evaluate its HQL placeholders.
 */
// OBUIAPP process definitions (and their parameters) use 32-char hex UUID ids;
// classic AD_Process / AD_Process_Para use sequential numeric ids.
const PROCESS_DEFINITION_ID_PATTERN = /^[0-9A-Fa-f]{32}$/;

const isProcessDefinitionId = (id: string | undefined): boolean =>
  typeof id === "string" && PROCESS_DEFINITION_ID_PATTERN.test(id);

export const buildProcessSelectorOverlay = (
  field: Field,
  processContext: ProcessSelectorContext
): Record<string, unknown> => {
  const { processId, recordValues } = processContext;
  // The values when the request is built, like Classic reads the form in `prepareDSRequest`.
  const values = processContext.getValues?.() ?? processContext.values;
  // ProcessParameterMapper sets `field.hqlName = parameter.name` (display
  // name) and `field.columnName = parameter.dBColumnName`. Classic's payload
  // sends the raw dBColumnName, so prefer `columnName` first.
  const columnName = field.columnName || field.hqlName || field.name;
  const overlay: Record<string, unknown> = {
    ...buildRecordContext(recordValues),
    ...values,
    ...buildOrgParams({ ...processContext, values }),
    [PROCESS_META_KEY_COLUMN_NAME]: columnName,
    [PROCESS_META_KEY_IS_SELECTOR_ITEM]: true,
  };
  // Only OBUIAPP defined processes carry a resolvable process definition +
  // Parameter. For a classic AD_Process (numeric id, e.g. Generate Invoices id
  // 119) these keys make SelectorDataSourceFilter look up a Parameter by a
  // classic AD_Process_Para id → null → NPE that DataSourceServlet swallows,
  // silently dropping the selector's HQL where clause (every row leaks through).
  if (isProcessDefinitionId(processId)) {
    overlay[PROCESS_META_KEY_PROCESS_ID] = processId;
    overlay[PROCESS_META_KEY_SELECTOR_FIELD_ID] = field.id;
  }
  return overlay;
};

/**
 * Builds the filtered form values to include in a SelectorDataSourceFilter context.
 * When HQL is available, only params referenced via @param@ placeholders are included.
 * Otherwise, falls back to inp* fields and process parameter raw keys.
 */
export const buildSelectorContextFormValues = (
  hqlSources: string,
  formValues: Record<string, EntityValue>
): Record<string, unknown> => {
  if (hqlSources.length > 0) {
    const hqlParams = new Set<string>();
    let match: RegExpExecArray | null;
    const regex = new RegExp(HQL_PARAM_PATTERN.source, "g");
    while ((match = regex.exec(hqlSources)) !== null) {
      hqlParams.add(match[1]);
    }
    return Object.fromEntries(
      Object.entries(formValues).filter(([key]) => SAFE_AD_FIELD_PATTERN.test(key) || hqlParams.has(key))
    );
  }

  return Object.fromEntries(
    Object.entries(formValues).filter(([key]) => INP_FIELD_PATTERN.test(key) || PROCESS_PARAM_KEY_PATTERN.test(key))
  );
};

/** A search typed while another load was running, with the field value it was typed for. */
interface PendingSearch<V> {
  value: V;
  term: string;
}

/** The fetch of the options: `reset` starts over from the first page, `search` filters them. */
type FetchOptions<V> = (currentValue: V, reset?: boolean, search?: string) => Promise<void>;

/**
 * Runs the search left pending by a load that has just ended, once, and forgets it.
 *
 * @param pendingSearchRef - Holds the pending search, if any
 * @param fetch - Fetch of the options
 */
export function runPendingSearch<V>(
  pendingSearchRef: { current: PendingSearch<V> | null },
  fetch: FetchOptions<V> | null
): void {
  const pending = pendingSearchRef.current;
  if (!pending || !fetch) return;
  pendingSearchRef.current = null;
  fetch(pending.value, true, pending.term);
}

export const useTableDirDatasource = ({
  field,
  pageSize = 75,
  initialPageSize = 75,
  isProcessModal = false,
  staticOptions,
  selectedRecordsCount,
  processContext,
}: UseTableDirDatasourceParams) => {
  // If static options are provided, use them instead of fetching
  const hasStaticOptions = staticOptions !== undefined;

  const { getValues, control } = useFormContext();
  const { tab, parentTab, parentRecord } = useTabContext();
  const windowId = tab?.window;
  const [records, setRecords] = useState<Record<string, string>[]>(
    hasStaticOptions ? staticOptions.map((opt) => ({ id: opt.id, _identifier: opt.name })) : []
  );
  const [columns, setColumns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error>();
  const [hasMore, setHasMore] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const value = useWatch({ name: field.hqlName });
  const fetchInProgressRef = useRef(false);
  /** The options of the latest response, read by a script that asked for them again (`item.fetchData`). */
  const lastResponseRef = useRef<Record<string, string>[]>([]);
  /** Latest search typed while another load was running; it runs as soon as that load ends (ETP-6431). */
  const pendingSearchRef = useRef<PendingSearch<typeof value> | null>(null);
  const fetchRef = useRef<FetchOptions<typeof value> | null>(null);
  // Server rows loaded so far: the next page starts right after them, as in Classic (its `_endRow` is inclusive,
  // so a page holds pageSize + 1 rows and a page number would point at the last row of the previous page).
  const nextStartRowRef = useRef(0);

  const isProductField =
    field.column?.reference === REFERENCE_IDS.PRODUCT ||
    field.column?.reference === "30" ||
    field.selector?.datasourceName === "ProductStockView";

  // Only search selectors (their own datasource) apply the threshold; TableDir combos and static
  // option lists are small and filtered as before.
  const minSearchChars =
    !hasStaticOptions && isSearchSelectorDatasource(field.selector?.datasourceName as string | undefined)
      ? SELECTOR_MIN_SEARCH_CHARS
      : 0;

  const parentData = useFormParent(FieldName.INPUT_NAME);

  const currentWarehouse = useUserStore((s) => s.currentWarehouse);

  const invoiceContext: Record<string, EntityValue> = useMemo(() => {
    // 1. Generic mapping using parentTab metadata (if available)
    if (parentTab?.fields && parentRecord) {
      const genericPayload = buildPayloadByInputName(parentRecord, parentTab.fields);
      return (genericPayload || FALLBACK_RESULT) as Record<string, EntityValue>;
    }

    // 2. Legacy fallback mapping for known fields
    if ((!isProductField && !parentRecord) || !tab?.fields) {
      return FALLBACK_RESULT;
    }

    const recordValues = buildPayloadByInputName(parentRecord, tab.fields);
    const context: Record<string, EntityValue> = {};

    for (const [sourceField, targetField] of Object.entries(INVOICE_FIELD_MAPPINGS)) {
      if (!recordValues) {
        return FALLBACK_RESULT;
      }
      const value = recordValues[sourceField];
      if (value !== null && value !== undefined && value !== "") {
        context[targetField] = value as EntityValue;
      }
    }

    return context;
  }, [isProductField, parentRecord, tab?.fields, parentTab?.fields]);

  const selectorId =
    field.selector?._selectorDefinitionId ||
    (isProductField ? PRODUCT_SELECTOR_DEFAULTS.FALLBACK_SELECTOR_ID : undefined);
  const transformFormValues = useCallback(
    (formData: Record<string, EntityValue>) => {
      const formValues: Record<string, EntityValue> = {};

      for (const [key, value] of Object.entries(formData)) {
        // `<field>$_entries` are the dropdown lists the form keeps for its own selectors, not request parameters:
        // as arrays they would be sent as "[object Object],…"
        if (key.endsWith("$_entries")) continue;

        const currentField = tab?.fields?.[key];
        const inputName = currentField?.inputName || key;

        formValues[inputName] = transformValueToClassicFormat(value);
      }

      return formValues;
    },
    [tab?.fields]
  );

  interface BaseBody {
    [key: string]: unknown;
    inpfinPaymentmethodId?: string;
    inpissotrx?: string;
    windowId?: string;
    "Deposit To"?: string;
    "Sales Transaction"?: string;
  }

  const buildRequestBody = useCallback(
    (startRow: number, endRow: number, currentValue: typeof value) => {
      /**
       * Internal helper to transform payload fields for process modals.
       */
      const applyProcessModalTransformations = (body: BaseBody): BaseBody => {
        const { inpfinPaymentmethodId, inpissotrx, windowId, ...rest } = body;
        const depositTo = body["Deposit To"];
        const salesTransaction = body["Sales Transaction"];

        let issotrxValue: boolean | undefined;
        if (inpissotrx !== undefined && inpissotrx !== null && inpissotrx !== "") {
          issotrxValue = inpissotrx === "Y";
        } else if (salesTransaction !== undefined && salesTransaction !== null && salesTransaction !== "") {
          issotrxValue = salesTransaction === "Y";
        }

        return {
          ...rest,
          ...(inpfinPaymentmethodId && { fin_paymentmethod_id: inpfinPaymentmethodId }),
          ...(depositTo && { fin_financial_account_id: depositTo }),
          ...(issotrxValue !== undefined && { issotrx: issotrxValue }),
        } as BaseBody;
      };

      /**
       * Ensures that standard field names are populated from their custom counterparts.
       * Extension module columns follow the pattern `em_<module>_<standard_column>`
       * (e.g. em_etcrm_c_bpartner_id → inpcBpartnerId). This mapping is derived
       * dynamically from the tab's field metadata so it works for any module.
       */
      const applyFieldMappings = (body: BaseBody): BaseBody => {
        if (!tab?.fields) return body;

        for (const fieldDef of Object.values(tab.fields)) {
          const { inputName, columnName } = fieldDef;
          if (!inputName?.startsWith("inpem") || !body[inputName]) continue;

          const standardInputName = deriveStandardInputName(inputName, columnName ?? "");
          if (standardInputName && !body[standardInputName]) {
            body[standardInputName] = body[inputName];
          }
        }

        return body;
      };

      /**
       * Carries the OBUISEL selector definition id when the field has one, so the
       * backend SelectorDataSourceFilter applies the selector's HQL where clause.
       * Returns an empty object for plain combos (no selector id) so their payload
       * stays unchanged.
       */
      const selectorDefinitionField = (): Partial<BaseBody> =>
        selectorId ? { [SELECTOR_META_KEY_DEFINITION_ID]: selectorId } : {};

      const formValues = transformFormValues(getValues());
      const invoiceValue = transformFormValues(invoiceContext);
      const shouldSendOrg = !isProcessModal || selectedRecordsCount === 1;

      // 1. Build Base Metadata
      // Use field.tab/field.column.table from metadata; fall back to the current tab
      // context when those are absent (common for custom-module fields).
      const effectiveTabId = field.tab || tab?.id || "";
      const effectiveTableId = field.column?.table || tab?.table || "";

      const effectiveSelector = field.selector ?? { ...COMBO_TABLE_SELECTOR_DEFAULTS, fieldId: field.id };

      // Process-parameter selectors have no window tab. Sending empty tab/table ids
      // makes the backend look up a Tab by "" → null → NPE in getWhereAndFilterClause.
      // Omitting the keys lets the backend skip the tab where clause (the selector's
      // own where clause is still applied via `_selectorDefinitionId`).
      const tabIdentifiers: Partial<BaseBody> = effectiveTabId
        ? { tabId: effectiveTabId, inpTabId: effectiveTabId }
        : {};
      const tableIdentifier: Partial<BaseBody> = effectiveTableId ? { inpTableId: effectiveTableId } : {};

      const baseBody: BaseBody = {
        _startRow: startRow.toString(),
        _endRow: endRow.toString(),
        _operationType: "fetch",
        ...effectiveSelector,
        moduleId: field.module,
        windowId,
        ...tabIdentifiers,
        inpwindowId: windowId,
        ...tableIdentifier,
        initiatorField: field.hqlName,
        _constructor: "AdvancedCriteria",
        _OrExpression: "true",
        ...(typeof currentValue !== "undefined" ? { _currentValue: currentValue } : {}),
        ...(shouldSendOrg && { _org: formValues.inpadOrgId || (parentData as any).inpadOrgId || "" }),
      };

      // 2. Build and Merge Context based on type
      const getSpecializedContext = (): Partial<BaseBody> => {
        if (isProcessModal) {
          // Datasources using the standard SelectorDataSourceFilter need form context
          // to resolve org/client security and field references.
          // Custom entity datasources (e.g. ETASK_Task_Priority, ETCRM_LeadStatus) break
          // when given full context because the backend NPEs on form fields that don't
          // exist as entity properties. They use lean payload instead.
          //
          // Only send full context when:
          //   1. datasourceName is "ADList" (reference list — explicitly needs form context)
          //   2. datasourceName is "ComboTableDatasourceService" (standard TableDir combos)
          //   3. No datasourceName is set but has SelectorDataSourceFilter (standard inline selectors)
          //
          // Custom entity datasources (any other datasourceName) always use lean payload.
          const usesStandardFilter =
            field.selector?.datasourceName === "ADList" ||
            field.selector?.datasourceName === "ComboTableDatasourceService" ||
            (!field.selector?.datasourceName &&
              field.selector?.filterClass === "org.openbravo.userinterface.selector.SelectorDataSourceFilter");

          if (usesStandardFilter) {
            return {
              _textMatchStyle: "substring",
              ...parentData,
              ...invoiceValue,
              ...formValues,
              ...selectorDefinitionField(),
            };
          }

          // Custom entity datasources that use SelectorDataSourceFilter need context
          // from the form to apply their HQL @param@ filters, but must NOT receive entity
          // fields that don't exist on the selector's target entity — those cause backend
          // NPE in SelectorDataSourceFilter.addWhereClause() on property.getPrimitiveObjectType().
          if (field.selector?.filterClass === "org.openbravo.userinterface.selector.SelectorDataSourceFilter") {
            // Strategy: extract @paramName@ placeholders from the selector's HQL
            // (stored in selector.hqlWhere / selector.whereClause / selector.hql).
            // Only send those specific params plus standard AD security fields.
            // This mirrors Classic's buildExtraContext() which sends only what the HQL needs.
            //
            // Fallback: if no HQL is found in frontend metadata, the backend applies the
            // HQL via _selectorDefinitionId. Send inp* fields + raw process parameter keys
            // (e.g. isConverted: "Y", currentStatus: "UUID") so @param@ placeholders resolve.
            const sel = field.selector as Record<string, unknown>;
            const hqlSources = [sel.hqlWhere, sel.whereClause, sel.hql, sel.filterExpression, sel.hqlFilterExpression]
              .filter((v): v is string => typeof v === "string" && v.length > 0)
              .join(" ");

            return {
              _textMatchStyle: "substring",
              ...parentData,
              ...invoiceValue,
              ...buildSelectorContextFormValues(hqlSources, formValues),
              ...selectorDefinitionField(),
            };
          }

          return {};
        }

        if (isProductField) {
          return {
            _noCount: "true",
            ...selectorDefinitionField(),
            ...formValues,
            ...invoiceValue,
          };
        }

        // Standard window context
        return {
          _textMatchStyle: "substring",
          ...parentData,
          ...invoiceValue,
          ...formValues,
        };
      };

      let finalBody = { ...baseBody, ...getSpecializedContext() };

      // 3. Post-processing transformations
      if (isProcessModal) {
        finalBody = applyProcessModalTransformations(finalBody);
      }

      finalBody = applyFieldMappings(finalBody);

      // 4. Process-Modal selector overlay: merge AFTER all other transforms so
      // the raw process-parameter keys (e.g. payment_method, received_in) and
      // the meta keys (_processDefinitionId, _selectorFieldId, columnName,
      // IsSelectorItem, _org, inpadOrgId) overwrite any empty fallbacks
      // produced upstream. Only runs when the caller explicitly provided a
      // `processContext`, so the standard-window selector path stays intact.
      if (isProcessModal && processContext) {
        finalBody = { ...finalBody, ...buildProcessSelectorOverlay(field, processContext) };
      }

      return finalBody;
    },
    [
      transformFormValues,
      getValues,
      invoiceContext,
      field,
      field.id,
      field.selector,
      field.module,
      field.tab,
      field.column?.table,
      field.hqlName,
      windowId,
      tab,
      isProductField,
      isProcessModal,
      selectorId,
      parentData,
      selectedRecordsCount,
      processContext,
    ]
  );

  const buildSearchCriteria = useCallback(
    (search: string, isProduct: boolean) => {
      const dummyId = new Date().getTime();
      const baseCriteria = [
        {
          fieldName: "_dummy",
          operator: "equals",
          value: String(dummyId),
        },
      ];

      const searchFields: string[] = [];

      // 1. Prioritize Selector Configuration
      const extraSearchFields = field.selector?.extraSearchFields as string | undefined;
      if (extraSearchFields) {
        searchFields.push(...extraSearchFields.split(",").map((f) => f.trim()));
      }

      const displayField = field.selector?.displayField as string | undefined;
      if (displayField && !searchFields.includes(displayField)) {
        searchFields.push(displayField);
      }

      // 2. Fallbacks if no fields defined in selector
      if (searchFields.length === 0) {
        if (isProduct) {
          searchFields.push(...PRODUCT_SELECTOR_DEFAULTS.SEARCH_FIELDS);
        } else {
          searchFields.push(...TABLEDIR_SELECTOR_DEFAULTS.SEARCH_FIELDS);
        }
      }

      const searchCriteria = searchFields.map((fieldName) => ({
        fieldName,
        operator: "iContains",
        value: search,
      }));

      return { dummyId, criteria: [...baseCriteria, ...searchCriteria] };
    },
    [field.selector]
  );

  const applyCriteria = useCallback(
    (params: Record<string, unknown>, search: string) => {
      if (!Array.isArray(params.criteria)) {
        params.criteria = [];
      }
      let criteria = params.criteria as string[];

      const applySelectorCriteria = () => {
        if (!field.selector?.criteria) return;
        try {
          const existingCriteria =
            typeof field.selector.criteria === "string" ? JSON.parse(field.selector.criteria) : field.selector.criteria;
          const criteriaList = Array.isArray(existingCriteria) ? existingCriteria : [existingCriteria];
          for (const c of criteriaList) {
            criteria.push(JSON.stringify(c));
          }
        } catch (e) {
          logger.warn("Failed to parse selector criteria", e);
        }
      };

      const applySearchCriteria = () => {
        if (!search) return;
        const { dummyId, criteria: searchCriteria } = buildSearchCriteria(search, isProductField);

        if (isProductField) {
          params.criteria = [JSON.stringify({ fieldName: "_dummy", operator: "equals", value: dummyId })];
          criteria = params.criteria as string[];
          params.operator = "or";
        }

        for (const criterion of searchCriteria) {
          criteria.push(JSON.stringify(criterion));
        }
      };

      const applyWarehouseFilter = () => {
        if (field.selector?.datasourceName !== "ProductStockView") return;

        // Check if we should skip the warehouse filter (e.g. for Requisition)
        if (field.selector?.skipWarehouseFilter) return;

        const hasWarehouseInContext =
          params.inpmWarehouseId !== undefined || params.mWarehouseId !== undefined || params.warehouse !== undefined;

        if (hasWarehouseInContext) {
          return;
        }

        let warehouseId = currentWarehouse?.id;

        // Try to get warehouse from parent record if available (e.g. Requisition Header)
        if (parentRecord) {
          const parentWarehouse = parentRecord.warehouse || parentRecord.mWarehouseId;
          if (parentWarehouse) {
            warehouseId = typeof parentWarehouse === "object" ? (parentWarehouse as any).id : parentWarehouse;
          }
        }

        if (warehouseId) {
          criteria.push(
            JSON.stringify({
              fieldName: "storageBin.warehouse",
              operator: "equals",
              value: warehouseId,
            })
          );
        }
      };

      applySelectorCriteria();
      applySearchCriteria();
      applyWarehouseFilter();
    },
    [
      buildSearchCriteria,
      isProductField,
      field.selector?.criteria,
      field.selector?.datasourceName,
      currentWarehouse?.id,
    ]
  );

  const processApiResponse = useCallback(
    (data: { response?: { data?: Record<string, string>[]; metadata?: { fields?: any[] } } }, reset: boolean) => {
      if (!data?.response?.data) {
        throw new Error(JSON.stringify(data));
      }

      const responseData = data.response.data;
      lastResponseRef.current = responseData;

      const updateColumns = () => {
        if (data.response?.metadata?.fields) {
          setColumns(data.response.metadata.fields);
        }
      };

      const checkHasMore = () => {
        if (!responseData.length || responseData.length < pageSize) {
          setHasMore(false);
        }
      };

      const mergeRecords = () => {
        if (reset) {
          setRecords(responseData);
          return;
        }

        const recordMap = new Map();

        const addRecordToMap = (record: Record<string, string>) => {
          const recordId = record.id || JSON.stringify(record);
          if (!recordMap.has(recordId)) {
            recordMap.set(recordId, record);
          }
        };

        for (const record of records) {
          addRecordToMap(record);
        }

        for (const record of responseData) {
          addRecordToMap(record);
        }

        setRecords(Array.from(recordMap.values()));
      };

      updateColumns();
      checkHasMore();
      mergeRecords();
    },
    [pageSize, records]
  );

  /**
   * Handles search/filter for static options without making API calls
   */
  const handleStaticOptionsSearch = useCallback(
    (search: string) => {
      if (!staticOptions) return;

      const filteredRecords = search
        ? staticOptions.filter((opt) => opt.name.toLowerCase().includes(search.toLowerCase()))
        : staticOptions;

      setRecords(filteredRecords.map((opt) => ({ id: opt.id, _identifier: opt.name })));
    },
    [staticOptions]
  );

  const fetch = useCallback(
    async (_currentValue: typeof value, reset = false, search = "") => {
      // Handle static options separately (no API call needed)
      if (hasStaticOptions) {
        handleStaticOptionsSearch(search);
        return;
      }

      if (!field || fetchInProgressRef.current) {
        return;
      }

      fetchInProgressRef.current = true;
      setLoading(true);

      if (reset) {
        setHasMore(true);
      }

      try {
        const startRow = reset ? 0 : nextStartRowRef.current;
        const { endRow } = getPageRange(startRow, reset ? initialPageSize : pageSize);

        const params = buildRequestBody(startRow, endRow, _currentValue);
        applyCriteria(params, search);

        const entityName =
          field.selector?.datasourceName || String(field.selector?._entityName ?? "") || COMBO_TABLE_DATASOURCE;

        const { data } = await datasource.client.post("/api/datasource", {
          entity: entityName,
          params,
        });

        if (isRestartedPage(startRow, data?.response?.startRow)) {
          // The page after the last option came out empty and the server answered the first rows again
          setHasMore(false);
          return;
        }
        processApiResponse(data, reset);
        nextStartRowRef.current = startRow + data.response.data.length;
      } catch (err) {
        logger.warn(err);
        if (reset) {
          setRecords([]);
        }
        setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setLoading(false);
        fetchInProgressRef.current = false;
        runPendingSearch(pendingSearchRef, fetchRef.current);
      }
    },
    [
      field,
      pageSize,
      initialPageSize,
      buildRequestBody,
      applyCriteria,
      processApiResponse,
      hasStaticOptions,
      handleStaticOptionsSearch,
    ]
  );
  fetchRef.current = fetch;

  const search = useCallback(
    (term: string) => {
      if (isBelowSearchThreshold(term, minSearchChars)) {
        // Too short to query: keep the term out of later fetches (focus, pagination) as well.
        setSearchTerm("");
        return;
      }
      setSearchTerm(term);
      if (fetchInProgressRef.current) {
        // The running load would drop this search and leave "No options found": run it once the load ends.
        pendingSearchRef.current = { value, term };
        return;
      }
      fetch(value, true, term);
    },
    [fetch, value, minSearchChars]
  );

  const loadMore = useCallback(() => {
    if (!loading && hasMore) {
      fetch(value, false, searchTerm);
    }
  }, [fetch, loading, hasMore, value, searchTerm]);

  const refetch = useCallback(
    (reset = true) => {
      fetch(value, reset, searchTerm);
    },
    [fetch, value, searchTerm]
  );

  // A script of the process dialog may ask this selector for its options again (Classic `item.fetchData(callback)`).
  useEffect(() => {
    if (!isProcessModal || hasStaticOptions || !control) return;
    return registerOptionsFetcher(control, field.hqlName, async () => {
      await fetch(value, true, "");
      return lastResponseRef.current;
    });
  }, [isProcessModal, hasStaticOptions, control, field.hqlName, fetch, value]);

  return {
    records,
    loading,
    error,
    refetch,
    loadMore,
    hasMore,
    search,
    searchTerm,
    columns,
    minSearchChars,
  };
};
