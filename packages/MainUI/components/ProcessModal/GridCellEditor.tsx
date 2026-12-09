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

import { memo, useCallback, useRef, useState } from "react";
import { CellEditorFactory } from "../Table/CellEditors";
import { getFieldReference } from "@/utils";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import { FieldType } from "@workspaceui/api-client/src/api/types";
import type { EntityData } from "@workspaceui/api-client/src/api/types";
import { datasource } from "@workspaceui/api-client/src/api/datasource";
import { useWindowReferenceGridContext } from "./WindowReferenceGridContext";
import SelectorModal from "../Form/FormView/selectors/SelectorModal";
import SearchIcon from "@workspaceui/componentlibrary/src/assets/icons/search.svg";
import IconButton from "@workspaceui/componentlibrary/src/components/IconButton";
import {
  fetchSelectorDefaultFilters,
  buildCriteriaFromDefaults,
  type SelectorCriteria,
  type DefaultFilterResponse,
} from "@/utils/form/selectors/defaultFilters";
import { buildSelectorDatasourceParams } from "@/utils/form/selectors/selectorColumns";
import { buildSelectorDefaultContext } from "@/utils/form/selectors/utils";
import { buildEtendoContext } from "@/utils/contextUtils";
import { useSelected } from "@/hooks/useSelected";
import { useLanguage } from "@/contexts/language";
import { COMBO_TABLE_DATASOURCE } from "@/hooks/datasource/constants";
import { addRowContextToParams, buildCellEditorField, buildGridRowContext } from "./utils/gridCellContext";
import { useTranslation } from "@/hooks/useTranslation";

// Field name used to attach the user's incremental search query as a criteria
// to selector-definition-backed datasource fetches. Matches the column shown in
// the inline dropdown (`_identifier`) so it filters by what the user sees.
const SEARCH_FIELD_NAME = "_identifier";

// Matches the modal-lupa pipeline (`useDatasource` defaults). Capped at 100 so
// the dropdown stays responsive and aligns with `DEFAULT_PAGE_SIZE` in table
// constants without re-importing it.
const PAGE_SIZE = 100;

type SelectorDefaultsCacheEntry = {
  defaults: DefaultFilterResponse;
  criteria: SelectorCriteria[];
};

const loadSelectorDefaults = async (
  selectorDefinitionId: string,
  context: Record<string, unknown>
): Promise<SelectorDefaultsCacheEntry> => {
  const defaults = await fetchSelectorDefaultFilters(selectorDefinitionId, context);
  const criteria = buildCriteriaFromDefaults(defaults, selectorDefinitionId);
  return { defaults, criteria };
};

/** References whose options come from a selector definition (Selector, Product), compared by id. */
const SELECTOR_REFERENCE_IDS: ReadonlySet<string> = new Set([
  FIELD_REFERENCE_CODES.SELECTOR.id,
  FIELD_REFERENCE_CODES.PRODUCT.id,
]);

/** Whether the reference of a field is a selector one (its metadata gives the reference id). */
export const isSelectorReference = (reference: unknown): boolean =>
  typeof reference === "string" && SELECTOR_REFERENCE_IDS.has(reference);

/** Whether the options of a field come from the combo datasource, which resolves them by the AD_Field (`fieldId`). */
// biome-ignore lint/suspicious/noExplicitAny: Dynamic field metadata
const usesComboDatasource = (field: any): boolean => field.selector?.datasourceName === COMBO_TABLE_DATASOURCE;

// Helper functions extracted to avoid recreation
// biome-ignore lint/suspicious/noExplicitAny: Dynamic payload structure from datasource API
const applyParameters = (payload: any, parameters: any, effectiveRecordValues: any) => {
  if (parameters) {
    // biome-ignore lint/complexity/noForEach: Simple iteration over parameters map
    Object.values(parameters).forEach((param: any) => {
      const paramValue = effectiveRecordValues?.[param.name];
      if (paramValue !== undefined && paramValue !== null && param.dBColumnName) {
        payload[param.dBColumnName] = paramValue;
      }
    });
  }
};

const applySelectorConfig = (payload: any, isSelector: boolean, field: any, selectorId: string | undefined) => {
  if (isSelector) {
    payload._noCount = "true";
    if (field.selector) {
      const selectorProps = [
        "filterClass",
        "_selectedProperties",
        "_selectorDefinitionId",
        "_extraProperties",
        "_sortBy",
      ];
      for (const prop of selectorProps) {
        if (field.selector[prop]) payload[prop] = field.selector[prop];
      }
    } else if (selectorId) {
      payload._selectorDefinitionId = selectorId;
    }
  } else {
    payload._textMatchStyle = "substring";
  }
};

const constructPayload = (
  field: any,
  tabId: string | undefined,
  effectiveRecordValues: any,
  session: any,
  parameters: any,
  isSelector: boolean,
  selectorId: string | undefined,
  shouldSendOrg: boolean
) => {
  const payload: any = {
    _startRow: "0",
    _endRow: "75",
    _operationType: "fetch",
    moduleId: field.module,
    windowId: tabId,
    tabId: field.tab || tabId,
    inpTabId: field.tab || tabId,
    inpwindowId: tabId,
    inpTableId: field.column?.table,
    initiatorField: field.hqlName,
    _constructor: "AdvancedCriteria",
    _OrExpression: "true",
    operator: "or",
    ...(shouldSendOrg && { _org: effectiveRecordValues?.inpadOrgId || session.adOrgId }),
    inpPickAndExecuteTableId: effectiveRecordValues?.inpTableId,
    ...effectiveRecordValues,
  };

  applyParameters(payload, parameters, effectiveRecordValues);
  applySelectorConfig(payload, isSelector, field, selectorId);
  // The combo datasource loads the AD_Field to know its column and validation rule (Classic `params.fieldId`)
  if (usesComboDatasource(field)) {
    payload.fieldId = field.selector.fieldId ?? field.id;
  }

  return payload;
};

/**
 * Search criteria of an options request. The combo datasource only reads a top-level `_identifier` criterion
 * (Classic `ComboTableDatasourceService`); other datasources take the advanced criteria on the name.
 */
const buildSearchCriteriaParam = (payload: Record<string, unknown>, searchQuery: string): string => {
  if (payload.fieldId) {
    return JSON.stringify({ fieldName: SEARCH_FIELD_NAME, operator: "iContains", value: searchQuery });
  }
  return JSON.stringify({
    fieldName: "_dummy",
    operator: "equals",
    value: new Date().getTime(),
    _constructor: "AdvancedCriteria",
    criteria: [{ fieldName: "name", operator: "iContains", value: searchQuery }],
  });
};

const fetchOptionsFromDatasource = async (apiUrl: string, payload: any, searchQuery?: string) => {
  const params = new URLSearchParams();

  for (const key of Object.keys(payload)) {
    if (payload[key] !== undefined && payload[key] !== null && typeof payload[key] !== "object") {
      params.append(key, String(payload[key]));
    }
  }

  if (searchQuery) {
    params.append("criteria", buildSearchCriteriaParam(payload, searchQuery));
    params.append("_sortBy", "_identifier");
  }

  const fullUrl = `${apiUrl}?${params.toString()}`;
  const response = await datasource.client.request(fullUrl, { method: "GET" });
  return response.data;
};

const mapResponseToOptions = (data: any) => {
  const responseData = data.response?.data || data.data || [];
  // The combo datasource opens an optional field's list with an empty entry: the editor has its own one
  return responseData
    .filter((item: any) => item?.id !== undefined)
    .map((item: any) => ({
      id: item.id,
      value: item.id,
      label: item._identifier || item.name || item.id,
      ...item,
    }));
};

export interface GridCellEditorProps {
  cell: any;
  row: any;
  col: any;
  fields: any[];
  onRecordChange?: (row: any, changes: any) => void;
  // biome-ignore lint/suspicious/noExplicitAny: validation object
  validationError?: any;
  /**
   * When true, paints the cell as errored even without a `validationError`.
   * Used by P&E grids to flag empty mandatory fields in a create-row.
   */
  forceError?: boolean;
  /** Notified after each edit; lets parents clear per-cell create-row errors. */
  onCellEdit?: (columnName: string) => void;
  /**
   * Monotonic counter from the grid context bumped whenever a field-interaction
   * sibling patch is applied (e.g. mutually-exclusive column zeroed). Not read
   * in the component body — its sole purpose is to invalidate the surrounding
   * `memo` comparator so the cell re-renders and re-reads `row.original`. See
   * `WindowReferenceGridContext.siblingPatchVersion`.
   */
  siblingPatchVersion?: number;
}

/**
 * Optimized Grid Cell Editor component
 * Uses context for shared grid data and refs for dynamic data to prevent unnecessary re-renders
 */
const GridCellEditorBase = ({
  cell,
  row,
  col,
  fields,
  onRecordChange,
  validationError,
  forceError,
  onCellEdit,
}: GridCellEditorProps) => {
  const { t } = useTranslation();
  const { effectiveRecordValuesRef, parametersRef, tabId, tab, session, fieldReadOnlyMap, shouldSendOrg } =
    useWindowReferenceGridContext();
  const { graph } = useSelected();
  const { language } = useLanguage();
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);

  // Memoizes the SelectorDefaultFilterActionHandler response per field so that
  // typing N letters in the dropdown only triggers 1 defaults fetch (not N).
  // Lives on the component instance; cleared when the editor unmounts.
  const defaultsCacheRef = useRef<Map<string, Promise<SelectorDefaultsCacheEntry>>>(new Map());

  // Classic filters the selectors and combos of a cell with the context of its row
  // (`OBPickAndExecuteGrid.getContextInfo(editRow)`): the header record plus the row values.
  const getRowContext = useCallback(
    () =>
      buildGridRowContext(
        row.original ?? {},
        tab?.fields ? Object.values(tab.fields) : fields,
        effectiveRecordValuesRef.current ?? {},
        tab?.table
      ),
    [row, tab, fields, effectiveRecordValuesRef]
  );

  // Find matched field definition
  const matchingField =
    fields.find((f) => f.name === col.header) ||
    fields.find((f) => f.columnName === col.columnName) ||
    (col.columnName.endsWith("_ID") ? fields.find((f) => f.columnName === col.columnName) : undefined);

  // Resolve reference code safely
  const reference = matchingField?.column?.reference || (matchingField as any)?.reference;
  const fieldType = getFieldReference(reference);

  const handleChange = useCallback(
    (newValue: any, selectedOption?: any) => {
      row.original[col.columnName] = newValue;
      // Mirror to the DB column name so the display reads the user's edit.
      // parseColumns puts the HQL/property name on `col.columnName` and the DB
      // name on `col.dbColumnName`; `getRawCellValue` (used by the column's
      // accessorFn) reads `value[dbColumnName] ?? value[hqlName]`. Initial 0s
      // seeded by handleAddRow under the DB key would otherwise shadow user
      // edits via the `??` chain (since 0 is not nullish).
      if (col.dbColumnName && col.dbColumnName !== col.columnName) {
        row.original[col.dbColumnName] = newValue;
      }

      // Identifier update logic for TableDir/Search
      if (
        selectedOption &&
        (fieldType === FieldType.TABLEDIR || fieldType === FieldType.SEARCH || isSelectorReference(reference))
      ) {
        const identifierLabel = selectedOption.label || selectedOption._identifier;
        row.original[`${col.columnName}$_identifier`] = identifierLabel;
        if (col.dbColumnName && col.dbColumnName !== col.columnName) {
          row.original[`${col.dbColumnName}$_identifier`] = identifierLabel;
        }
      }

      // Notify parent of change
      if (onRecordChange) {
        onRecordChange(row, {
          [col.columnName]: newValue,
          ...(selectedOption
            ? { [`${col.columnName}$_identifier`]: selectedOption.label || selectedOption._identifier }
            : {}),
        });
      }

      cell.row._valuesCache[cell.column.id] = newValue;

      // Tell the parent that this cell has been touched so create-row
      // mandatory errors can be dismissed per cell. Use `dbColumnName` (the DB
      // column name) when present — it's the key stored in `createRowErrors`.
      // `col.columnName` here is the parsed HQL camelCase name, so falling
      // back to it preserves behavior for callers that don't supply dbColumnName.
      if (onCellEdit) {
        onCellEdit(col.dbColumnName ?? col.columnName);
      }
    },
    [
      col.columnName,
      col.dbColumnName,
      fieldType,
      reference,
      onRecordChange,
      onCellEdit,
      cell.column.id,
      cell.row._valuesCache,
      row,
    ]
  );

  const loadOptionsViaSelector = useCallback(
    async (field: any, searchQuery?: string) => {
      const selectorDefinitionId = field.selector?._selectorDefinitionId as string | undefined;
      if (!selectorDefinitionId) return [];

      const targetEntity = (field.selector?.datasourceName as string) || field.referencedEntity;
      if (!targetEntity) return [];

      // Compute the context BEFORE keying the cache: the response of
      // SelectorDefaultFilterActionHandler depends on the context, so a cache
      // keyed only by field.id risks serving a stale response built from an
      // incomplete context (e.g. the editor's first invocation on mount, when
      // the parent form's record values may not yet be populated). Fingerprinting
      // the context via `JSON.stringify` makes the cache self-invalidate when
      // the upstream values change, while still deduplicating keystroke spam
      // (between letters the context is identical → cache hit).
      const rowContext = getRowContext();
      const context = buildSelectorDefaultContext(rowContext, tab ?? null, session);
      const cacheKey = `${field.id ?? selectorDefinitionId}|${JSON.stringify(context)}`;
      let cached = defaultsCacheRef.current.get(cacheKey);
      if (!cached) {
        cached = loadSelectorDefaults(selectorDefinitionId, context);
        defaultsCacheRef.current.set(cacheKey, cached);
      }
      const { defaults, criteria } = await cached;

      const etendoContext = tab && graph ? buildEtendoContext(tab, graph) : {};
      const params = buildSelectorDatasourceParams({
        field,
        etendoContext,
        language,
        sorting: [],
        currentTab: tab ?? null,
        formValues: rowContext,
        columnFilters: [],
        defaultCriteria: criteria,
        defaultFilterResponse: defaults,
        // `gridColumns` are intentionally empty here: they're only consumed by
        // `getHiddenDefaultCriteria` inside `buildSelectorDatasourceParams`,
        // which drops criteria whose `fieldName` matches a visible column in
        // the lupa modal grid (e.g. `customer`). The lupa flow re-inserts those
        // dropped criteria via `preloadFiltersFromCriteria` → `columnFilters` →
        // `useDatasource`'s criteria stitching. The inline dropdown has no
        // such UI and skips that pipeline, so we keep ALL criteria on the wire
        // by giving `getHiddenDefaultCriteria` an empty visible-keys set.
        gridColumns: [],
      });
      addRowContextToParams(params, rowContext);

      if (searchQuery) {
        const existing = Array.isArray(params.criteria) ? (params.criteria as SelectorCriteria[]) : [];
        params.criteria = [...existing, { fieldName: SEARCH_FIELD_NAME, operator: "iContains", value: searchQuery }];
      }

      // Pagination + text-match params. `useDatasource → loadData` normally
      // adds these before calling `datasource.get`; since we call `datasource.get`
      // directly, we must replicate them or the backend rejects the request
      // with "Data was tried to be fetched from server without pagination".
      // Unprefixed keys (`startRow`, `endRow`, `textMatchStyle`, `noActiveFilter`)
      // are auto-prefixed with `_` by `Datasource.buildParams`.
      params.startRow = 0;
      params.endRow = PAGE_SIZE;
      params.textMatchStyle = "substring";
      params.noActiveFilter = true;

      const result = (await datasource.get(targetEntity, params)) as { data?: unknown };
      return mapResponseToOptions(result.data ?? result);
    },
    [getRowContext, tab, session, graph, language]
  );

  const loadOptions = useCallback(
    async (field: any, searchQuery?: string) => {
      try {
        if (field.selector?._selectorDefinitionId) {
          return await loadOptionsViaSelector(field, searchQuery);
        }

        const fieldRef = field.column?.reference || field.reference;
        const isSelector = isSelectorReference(fieldRef);
        const selectorId = field.selector?._selectorDefinitionId;
        const datasourceName = field.selector?.datasourceName;

        const apiUrl = datasourceName
          ? `/api/datasource/${datasourceName}`
          : `/sws/com.etendorx.das.legacy.utils/datasource/${field.columnName || field.name}`;

        const payload = constructPayload(
          field,
          tabId,
          getRowContext(),
          session,
          parametersRef.current,
          isSelector,
          selectorId,
          shouldSendOrg
        );
        // The combo datasource resolves window-scoped context values with the window of the grid tab
        if (tab?.window) {
          payload.windowId = tab.window;
        }

        const data = await fetchOptionsFromDatasource(apiUrl, payload, searchQuery);
        return mapResponseToOptions(data);
      } catch (e) {
        console.error("Error loading options", e);
        return [];
      }
    },
    [tabId, tab, session, getRowContext, parametersRef, shouldSendOrg, loadOptionsViaSelector]
  );

  if (!matchingField) {
    return null;
  }

  // Generate unique IDs for accessibility
  const fieldId = `grid-cell-${row.id}-${col.columnName}`;

  // Validation state. Errors render as a red border only (set via `hasError`
  // on the inner editor). The previous variant also rendered the message
  // below the input, but that was removed as a UX workaround until a richer
  // indicator (e.g. tooltip) lands.
  const hasError = !!validationError || forceError === true;

  const isFieldReadOnly = fieldReadOnlyMap?.[col.columnName] || fieldReadOnlyMap?.[col.accessorKey] || false;

  // Magnifying-glass: identical predicate to GenericSelector.tsx (form mode).
  const hasTableRelated = matchingField.selector?.hasTableRelated === true;
  const showSearchButton = hasTableRelated && !isFieldReadOnly;

  // Mirror GenericSelector.handleSelect: resolve the real ID via `valueField`,
  // synthesize an option carrying the displayable identifier, then route the
  // selection through the same `handleChange` used by the dropdown editor —
  // that keeps `$_identifier` propagation and `onRecordChange` notification
  // unified across both paths.
  const handleModalSelect = (record: EntityData) => {
    const valueField = matchingField.selector?.valueField as string | undefined;
    const displayField = matchingField.selector?.displayField as string | undefined;
    const resolvedId = (valueField ? record[valueField] : record.id) as string | undefined;
    if (!resolvedId) return;
    const label = (displayField ? record[displayField] : record._identifier) as string | undefined;
    const option = { id: resolvedId, value: resolvedId, label: label ?? "", ...record };
    handleChange(resolvedId, option);
  };

  return (
    <div className="w-full">
      <div className="flex w-full items-center gap-1">
        <div className="flex-grow min-w-0">
          <CellEditorFactory
            fieldType={fieldType}
            value={row.original[col.columnName]}
            onChange={handleChange}
            field={buildCellEditorField(matchingField, row.original ?? {}, col, fieldType)}
            rowId={row.id}
            columnId={cell.column.id}
            loadOptions={loadOptions}
            disabled={isFieldReadOnly}
            hasError={hasError}
            showTooltip={false}
            onBlur={() => {}}
            id={fieldId}
            name={col.columnName}
            data-testid={`grid-cell-editor-${col.columnName}`}
          />
        </div>
        {showSearchButton && (
          <IconButton
            onClick={() => setIsSearchModalOpen(true)}
            className="w-8 h-8 flex-shrink-0"
            tooltip={t("table.tooltips.search")}
            tooltipPosition="top"
            data-testid={`grid-cell-search-${col.columnName}`}>
            <SearchIcon className="w-5 h-5 fill-current" data-testid="SearchIcon__618d78" />
          </IconButton>
        )}
      </div>
      {isSearchModalOpen && (
        <SelectorModal
          field={matchingField}
          isOpen={isSearchModalOpen}
          onClose={() => setIsSearchModalOpen(false)}
          onSelect={handleModalSelect}
          getValues={getRowContext}
          currentTab={tab ?? null}
          data-testid="SelectorModal__618d78"
        />
      )}
    </div>
  );
};

/**
 * Memoized version of GridCellEditor
 * Only re-renders when cell value or row/column identity changes
 * Context values (effectiveRecordValues, parameters) are handled via refs internally
 *
 * We also compare validationError to trigger re-render on new errors
 */
export const GridCellEditor = memo(GridCellEditorBase, (prevProps, nextProps) => {
  return (
    // Important! Re-render if validation status changes
    // Bumped by field-interactions in the parent grid; forces re-render so the
    // sibling cell re-reads `row.original` after a mutually-exclusive zeroing.
    prevProps.cell.getValue() === nextProps.cell.getValue() &&
    prevProps.row.id === nextProps.row.id &&
    prevProps.col.columnName === nextProps.col.columnName &&
    prevProps.validationError === nextProps.validationError &&
    prevProps.forceError === nextProps.forceError &&
    prevProps.siblingPatchVersion === nextProps.siblingPatchVersion
  );
});

GridCellEditor.displayName = "GridCellEditor";
