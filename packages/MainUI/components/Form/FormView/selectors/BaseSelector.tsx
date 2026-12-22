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
import { useCallout } from "@/hooks/useCallout";
import { useDebounce } from "@/hooks/useDebounce";
import { useUserStore } from "@/stores/userStore";
import { useCalloutHighlightStore } from "@/stores/calloutHighlightStore";
import { CalloutHighlightOverlay } from "@/components/CalloutHighlightOverlay";
import { useServerFieldErrorsStore } from "@/stores/serverFieldErrorsStore";
import { ServerFieldErrorOverlay } from "../ServerFieldErrorOverlay";
import {
  collectChangedFieldNames,
  getFormHighlightScope,
  toCalloutFieldValue,
} from "@/utils/callouts/calloutHighlight";
import { globalCalloutManager } from "@/services/callouts";
import { buildPayloadByInputName, EMPTY_AS_UNDEFINED_FUNCTION, parseDynamicExpression } from "@/utils";
import { logger } from "@/utils/logger";
import { getEvaluationContext } from "@/utils/evaluation/sharedEvaluationContext";
import { isDebugCallouts } from "@/utils/debug";
import { deriveStandardInputName } from "@/utils/form/extensionFieldUtils";
import { applyOutFields, buildGridVisibleProperties } from "@/utils/callouts/calloutPayload";
import { type Field, type FormInitializationResponse, FormMode } from "@workspaceui/api-client/src/api/types";
import { getFieldsByColumnName } from "@workspaceui/api-client/src/utils/metadata";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import Label from "../Label";
import { GenericSelector } from "./GenericSelector";
import useDisplayLogic from "@/hooks/useDisplayLogic";
import { useExpressionDependencies } from "@/hooks/useExpressionDependencies";
import { useFormInitializationContext } from "@/contexts/FormInitializationContext";
import useFormParent from "@/hooks/useFormParent";
import { toClassicBoolean } from "@/utils/toClassicBoolean";
import { FIELD_REFERENCE_CODES, CALLOUT_TRIGGERS } from "@/utils/form/constants";
import { FORM_FIELD_NAME_ATTRIBUTE } from "@/utils/form/focus";
import { getFieldColspan } from "@/utils/form/fieldColspan";
import { handleFieldLinkOutShortcut } from "@/utils/form/keyboard";
import FieldLabelRow from "./components/FieldLabelRow";
import FieldFullTextTooltip from "./components/FieldFullTextTooltip";

// Module-level cache: expressions come from fixed application-dictionary metadata and
// never change at runtime, so a compiled Function can be reused indefinitely.
// This avoids repeated `new Function()` calls (which are expensive) on every render.
// biome-ignore lint/complexity/noBannedTypes: new Function() returns Function, not a narrower callable type
const compiledExpressionCache = new Map<string, Function>();

export const compileExpression = (expression: string) => {
  const cached = compiledExpressionCache.get(expression);
  if (cached) return cached;

  try {
    // Shim for legacy OpenBravo/Etendo functions used in expressions
    const obShim = `
      var ${EMPTY_AS_UNDEFINED_FUNCTION} = function(val) {
        return val === "" || val === null ? undefined : val;
      };
      var normalize = function(val) {
        if (typeof val === "boolean") return val ? "Y" : "N";
        return val;
      };
      var OB = {
        Utilities: {
          getValue: function(obj, prop) { 
            var val = obj && obj[prop];
            return (val === null || val === undefined) ? '' : val;
          },
          PropertyStore: function(ctx, prop) { return ctx && (ctx[prop] || ctx['$'+prop] || ctx['#'+prop]); }
        },
        PropertyStore: function(ctx, prop) { return ctx && (ctx[prop] || ctx['$'+prop] || ctx['#'+prop]); },
        getExpression: function() { return true; }, // Fallback for complex expressions
        PropertyStore: {
          get: (key, keyWindowId) => {
            // 1. Check context (session attributes with #/$ prefixes)
            // Note: the SmartContext Proxy returns "" for unknown keys (not undefined/null),
            // so we must also skip "" to allow the localStorage fallback to work.
            const fromContext = context[key] ?? context['#' + key] ?? context['$' + key];
            if (fromContext !== undefined && fromContext !== null && fromContext !== '') return normalize(fromContext);
            // 2. Check preferences loaded from backend (stored in localStorage at login).
            // The window-scoped key wins over the global one, and an explicit windowId argument
            // wins over the one the caller compiled this expression with — same resolution order
            // as classic OB.PropertyStore.get(propertyName, windowId).
            const wid = keyWindowId || windowId;
            try {
              const prefs = JSON.parse(localStorage.getItem('etendo_preferences') || '{}');
              if (wid && prefs[key + '_' + wid]) return normalize(prefs[key + '_' + wid]);
              if (prefs[key] !== undefined) return normalize(prefs[key]);
              // Case-insensitive fallback
              const lowerKey = key.toLowerCase();
              for (const k of Object.keys(prefs)) {
                if (k.toLowerCase() === lowerKey) return normalize(prefs[k]);
              }
            } catch (e) { /* ignore parse errors */ }
            return undefined;
          }
        },
        getSession: function() {
            return {
                getAttribute: function(prop) { 
                    var val = context[prop] || context['$'+prop] || context['#'+prop];
                    if (val === undefined && typeof currentValues !== 'undefined') {
                        val = currentValues[prop] || currentValues['$'+prop] || currentValues['#'+prop];
                    }
                    return val;
                }
            };
        },
        getFilterExpression: () => null
      };
    `;

    // Security: Shadow global objects to prevent access from within the expression
    // This provides depth-in-defense for the trusted metadata model
    const securityShim = `
      var window = undefined;
      var document = undefined;
      var fetch = undefined;
      var XMLHttpRequest = undefined;
      var alert = undefined;
    `;

    // This dynamic execution is required to evaluate business logic defined in the Application Dictionary.
    // The Input 'expression' comes from the system metadata (trusted source) and is not user-supplied.
    // `windowId` is a parameter rather than baked into the body so the cache can stay keyed by
    // the expression alone: the same expression is evaluated from several windows.
    const compiled = new Function(
      // NOSONAR typescript:S1523
      "context",
      "currentValues",
      "windowId",
      `${securityShim} ${obShim} return ${parseDynamicExpression(expression)};`
    );
    compiledExpressionCache.set(expression, compiled);
    return compiled;
  } catch (error) {
    logger.error("Error compiling expression:", expression, error);
    const fallback = () => true;
    compiledExpressionCache.set(expression, fallback);
    return fallback;
  }
};

const isImmediateCalloutField = (reference: string) => {
  const fieldEntry = Object.values(FIELD_REFERENCE_CODES).find((code) => code.id === reference);
  return fieldEntry?.calloutTrigger === CALLOUT_TRIGGERS.ON_CHANGE;
};

const COL_START_CLASS: Record<number, string> = {
  1: "col-start-1",
  2: "col-start-2",
  3: "col-start-3",
};
const COL_SPAN_CLASS: Record<number, string> = {
  1: "col-span-1",
  2: "col-span-2",
  3: "col-span-3",
};

// A field that spans several columns keeps the label as wide as in a single column, so its input takes the rest.
// The label takes 45% of a single column: with a third, the leader, the gaps and the asterisk left only a few
// characters of the label at 1280px.
const LABEL_WIDTH_CLASS: Record<number, string> = {
  1: "w-[45%]",
  2: "w-[22.5%]",
  3: "w-[15%]",
};
const INPUT_WIDTH_CLASS: Record<number, string> = {
  1: "w-[55%]",
  2: "w-[77.5%]",
  3: "w-[85%]",
};
const labelWidthClass = (colSpan: number | null | undefined): string =>
  LABEL_WIDTH_CLASS[colSpan ?? 1] ?? LABEL_WIDTH_CLASS[1];
const inputWidthClass = (colSpan: number | null | undefined): string =>
  INPUT_WIDTH_CLASS[colSpan ?? 1] ?? INPUT_WIDTH_CLASS[1];
const fieldRowClass = (isExpandedField: boolean): string =>
  `flex w-full ${isExpandedField ? "items-start" : "items-center"}`;
const ROW_SPAN_CLASS: Record<number, string> = {
  1: "row-span-1",
  2: "row-span-2",
  3: "row-span-3",
  4: "row-span-4",
  5: "row-span-5",
  6: "row-span-6",
};

interface BaseSelectorProps {
  field: Field;
  formMode?: FormMode;
  forceReadOnly?: boolean;
  colStart?: number;
}

const BaseSelectorComp = ({ field, formMode = FormMode.EDIT, forceReadOnly, colStart }: BaseSelectorProps) => {
  // Field type mapping corrected - reference "10" now properly maps to TEXT

  const formMethods = useFormContext();
  const { getValues, setValue, register, formState, getFieldState } = formMethods;
  const { isFormInitializing, isSettingInitialValues, setIsSettingInitialValues } = useFormInitializationContext();
  const { tab, record, parentRecord, parentTab, setAuxiliaryInputs } = useTabContext();
  const fieldsByColumnName = useMemo(() => getFieldsByColumnName(tab), [tab]);

  // Lookup map for property field keys returned by FIC in columnValues.
  // FIC CHANGE/EDIT responses use "_propertyField_{propertyPath}_{columnName}" as the key.
  // e.g. "_propertyField_type_Type" → the "Type" field (hqlName = "type").
  const fieldsByPropertyFieldKey = useMemo(() => {
    return Object.values(tab.fields).reduce(
      (acc, f) => {
        if (f.column?.propertyPath && f.inputName) {
          // inputName is "inp_propertyField_type_Type" → strip "inp" → "_propertyField_type_Type"
          acc[f.inputName.replace(/^inp/, "")] = f;
        }
        return acc;
      },
      {} as Record<string, Field>
    );
  }, [tab.fields]);
  const session = useUserStore((s) => s.session);
  const highlightCalloutFields = useCalloutHighlightStore((s) => s.highlightFields);
  const parentData = useFormParent();

  const getParentId = useCallback(() => {
    const parentIds = Object.values(parentData)
      .filter((value) => value && value !== "null" && value !== null)
      .map((value) => String(value));
    return parentIds.length > 0 ? parentIds[0] : "null";
  }, [parentData]);

  // For extension module fields (inputName starts with "inpem"), derive the standard
  // CHANGED_COLUMN so the backend executes the standard callout chain.
  // e.g. em_etcrm_c_bpartner_id → inpcBpartnerId triggers SL_Order_BPartner instead of
  // the CRM-specific callout that returns empty columnValues.
  const standardChangedColumn = useMemo(
    () => deriveStandardInputName(field.inputName, field.columnName ?? ""),
    [field.inputName, field.columnName]
  );

  const executeCalloutBase = useCallout({
    field,
    parentId: getParentId(),
    changedColumnOverride: standardChangedColumn,
  });
  const debouncedCallout = useDebounce(executeCalloutBase, 300);
  const value = useWatch({ name: field.hqlName });
  const previousValue = useRef(value);
  const clearServerFieldError = useServerFieldErrorsStore((s) => s.clearFieldError);
  const lastWatchedValueRef = useRef(value);
  const fieldsByHqlName = useMemo(() => tab?.fields || {}, [tab?.fields]);
  const optionData = useWatch({ name: `${field.hqlName}_data` });

  // Find all property fields that derive their value from this FK field.
  // e.g., if this field is "file" (hqlName) and another tab field has
  // column.propertyPath = "file.type", that field depends on this one.
  const dependentPropertyFields = useMemo(
    () =>
      Object.values(tab.fields).filter((f) => {
        if (!f.column?.propertyPath) return false;
        return f.column.propertyPath.startsWith(`${field.hqlName}.`);
      }),
    [tab.fields, field.hqlName]
  );

  const isSettingFromCallout = useRef(false);

  const readOnlyValues = useExpressionDependencies(field.readOnlyLogicExpression);

  const isDisplayed = useDisplayLogic({ field });

  const isReadOnly = useMemo(() => {
    if (forceReadOnly) return true;
    if (field.isReadOnly) return true;
    // Property fields (column.propertyPath, e.g. "file.type") are always read-only.
    // They display a derived property of a related entity and cannot be edited directly
    // in this form — the value is auto-populated by the FIC when the related entity is
    // selected, exactly matching Etendo Classic behaviour.
    if (field.column?.propertyPath) return true;
    if (!field.isUpdatable) return FormMode.NEW !== formMode;
    if (!field.readOnlyLogicExpression) return false;
    const compiledExpr = compileExpression(field.readOnlyLogicExpression);

    try {
      // Same context as building it from { ...record, ...readOnlyValues }, shared with the other fields
      const smartContext = getEvaluationContext(
        {
          values: record || undefined,
          fields: tab.fields,
          parentValues: parentRecord || undefined,
          parentFields: parentTab?.fields,
          context: session,
          windowId: tab.window,
        },
        readOnlyValues
      );
      return toClassicBoolean(compiledExpr(smartContext, smartContext, tab.window));
    } catch (error) {
      logger.warn("Error executing expression:", compiledExpr, error);
      return true;
    }
  }, [field, formMode, session, readOnlyValues, forceReadOnly, record, parentRecord, parentTab, tab]);

  const applyColumnValues = useCallback(
    (columnValues: FormInitializationResponse["columnValues"]) => {
      // Values before the callout, to highlight only the fields it actually changed
      const previousValues = getValues();
      const appliedFieldValues: Record<string, unknown> = {};

      for (const [column, { value, identifier }] of Object.entries(columnValues ?? {})) {
        // Regular column lookup first; fall back to property-field key lookup so that
        // FIC responses with "_propertyField_{path}_{col}" keys correctly update the field.
        const targetField = fieldsByColumnName[column] ?? fieldsByPropertyFieldKey[column];
        const hqlName = targetField?.hqlName ?? column;

        // Etendo encodes boolean (YES_NO, reference "20") as "" for false and "Y" for true.
        // Convert to JS booleans so SmartContext normalizes them correctly for display logic.
        const processedValue = toCalloutFieldValue(targetField, value);

        if (targetField) {
          appliedFieldValues[hqlName] = processedValue;
        }

        setValue(hqlName, processedValue, { shouldDirty: false });

        if (targetField && identifier) {
          setValue(`${hqlName}$_identifier`, identifier, { shouldDirty: false });
        } else if (targetField && !identifier && value) {
          setValue(`${hqlName}$_identifier`, "", { shouldDirty: false });
        }

        // If the callout returned restricted entries for this field, expose them to selectors
        const withEntries = (columnValues as Record<string, { entries?: Array<{ id: string; _identifier: string }> }>)[
          column
        ]?.entries;
        if (withEntries?.length) {
          setValue(
            `${hqlName}$_entries`,
            withEntries.map((e) => ({ id: e.id, label: e._identifier })),
            { shouldDirty: false }
          );
        }
      }

      highlightCalloutFields(
        getFormHighlightScope(tab.id),
        collectChangedFieldNames(previousValues, appliedFieldValues)
      );
    },
    [fieldsByColumnName, fieldsByPropertyFieldKey, getValues, setValue, highlightCalloutFields, tab.id]
  );

  const applyAuxiliaryInputValues = useCallback(
    (auxiliaryInputValues: FormInitializationResponse["auxiliaryInputValues"]) => {
      const auxUpdates: Record<string, string> = {};
      for (const [column, { value }] of Object.entries(auxiliaryInputValues ?? {})) {
        const targetField = fieldsByColumnName[column];
        const hqlName = targetField?.hqlName || column;
        setValue(hqlName, value, { shouldDirty: false });
        auxUpdates[column] = value;
        if (hqlName !== column) auxUpdates[hqlName] = value;
      }
      setAuxiliaryInputs((prev) => ({ ...prev, ...auxUpdates }));
    },
    [fieldsByColumnName, setValue, setAuxiliaryInputs]
  );

  const executeCallout = useCallback(
    async (skipDebounce = false) => {
      if (!tab || (!field.column.callout && dependentPropertyFields.length === 0)) return;

      try {
        const entityKeyColumn = tab.fields.id.columnName;
        const payload = buildPayloadByInputName(getValues(), fieldsByHqlName) as Record<string, unknown>;

        // For extension module fields (inpem*), copy the value to the standard inp field
        // so the standard backend callout (e.g. SL_Order_BPartner) has the correct value.
        // The standard field may be hidden in the form and carry an empty value.
        if (standardChangedColumn && payload?.[field.inputName] !== undefined && !payload[standardChangedColumn]) {
          payload[standardChangedColumn] = payload[field.inputName];
        }

        const gridVisibleProperties = buildGridVisibleProperties(tab);

        const calloutData = {
          ...session,
          ...payload,
          inpKeyName: fieldsByColumnName[entityKeyColumn].inputName,
          inpTabId: tab.id,
          inpTableId: tab.table,
          inpkeyColumnId: entityKeyColumn,
          keyColumnName: entityKeyColumn,
          _entityName: tab.entityName,
          inpwindowId: tab.window,
          _gridVisibleProperties: gridVisibleProperties,
        } as Record<string, any>;

        applyOutFields(field, optionData, calloutData, setValue);

        const data = skipDebounce ? await executeCalloutBase(calloutData) : await debouncedCallout(calloutData);

        if (data) {
          // Prevent cascading callouts across fields while applying server-driven values
          globalCalloutManager.suppress();
          isSettingFromCallout.current = true;
          try {
            if (isDebugCallouts()) logger.debug(`[Callout] Applying values for field: ${field.hqlName}`, data);
            applyColumnValues(data.columnValues);
            applyAuxiliaryInputValues(data.auxiliaryInputValues);
          } finally {
            // Resume after react-hook-form state updates flush
            setTimeout(() => {
              isSettingFromCallout.current = false;
              globalCalloutManager.resume();
            }, 0);
          }
        }
      } catch (err) {
        logger.error("Callout execution failed:", err);
        throw err;
      }
    },
    [
      field.column.callout,
      field.inputName,
      field.hqlName,
      field.selector,
      tab,
      getValues,
      setValue,
      fieldsByHqlName,
      session,
      fieldsByColumnName,
      optionData,
      debouncedCallout,
      executeCalloutBase,
      applyColumnValues,
      applyAuxiliaryInputValues,
      dependentPropertyFields.length,
      standardChangedColumn,
    ]
  );

  const shouldExecuteCallout = useCallback(
    (currentValue: any): boolean => {
      if (!field.column.callout && dependentPropertyFields.length === 0) return false;
      if (isSettingFromCallout.current) return false;
      if (globalCalloutManager.isSuppressed()) return false;

      if (isFormInitializing) return false;
      if (isSettingInitialValues) return false;

      if (formMode === FormMode.NEW) {
        // Read live: a value committed in the same blur is not yet in the dirty fields of this render
        const fieldState = getFieldState(field.hqlName).isDirty;
        if (!fieldState) {
          if (isDebugCallouts()) {
            logger.debug(`[Callout] Skipped (field not dirty in NEW mode): ${field.hqlName}`, {
              formState: formState.dirtyFields,
              fieldState,
            });
          }
          return false;
        }
      }

      if (previousValue.current === currentValue) return false;

      return true;
    },
    [
      field.hqlName,
      field.column.callout,
      isFormInitializing,
      isSettingInitialValues,
      formMode,
      formState.dirtyFields,
      getFieldState,
      dependentPropertyFields.length,
    ]
  );

  const runCallout = useCallback(
    async (skipDebounce = false) => {
      const currentValue = getValues(field.hqlName);

      if (isDebugCallouts()) {
        logger.debug(`[Callout] Attempting to run callout for field: ${field.hqlName}`, {
          hasCallout: !!field.column.callout,
          hasDependentProperties: dependentPropertyFields.length > 0,
          value: currentValue,
          previousValue: previousValue.current,
          isSettingFromCallout: isSettingFromCallout.current,
          isFormInitializing,
          isSettingInitialValues,
          fieldDirty: formState.dirtyFields[field.hqlName],
          isCalloutRunning: globalCalloutManager.isCalloutRunning(),
          isSuppressed: globalCalloutManager.isSuppressed(),
          skipDebounce,
        });
      }

      if (isFormInitializing || isSettingInitialValues) {
        if (isDebugCallouts()) {
          logger.debug(`[Callout] Skipped & Synced (Init): ${field.hqlName}`, {
            value: currentValue,
            isFormInitializing,
            isSettingInitialValues,
          });
        }
        previousValue.current = currentValue;
        return;
      }

      if (!shouldExecuteCallout(currentValue)) return;

      if (globalCalloutManager.isCalloutRunning()) {
        if (isDebugCallouts()) logger.debug(`[Callout] Deferred (callout running): ${field.hqlName}`);
        await globalCalloutManager.executeCallout(field.hqlName, () => executeCallout(skipDebounce));
        return;
      }

      previousValue.current = currentValue;

      if (isDebugCallouts())
        logger.debug(`[Callout] Executing callout for field: ${field.hqlName}`, { value: currentValue });
      await globalCalloutManager.executeCallout(field.hqlName, () => executeCallout(skipDebounce));
    },
    [
      field.hqlName,
      field.column.callout,
      shouldExecuteCallout,
      getValues,
      executeCallout,
      isFormInitializing,
      isSettingInitialValues,
      formState.dirtyFields,
    ]
  );

  useEffect(() => {
    if (isFormInitializing || isSettingInitialValues) {
      previousValue.current = value;
    } else if (isImmediateCalloutField(field.column.reference ?? "")) {
      runCallout();
    }
  }, [isFormInitializing, isSettingInitialValues, value, field.column.reference, runCallout]);

  // A new value, typed or set by a callout or a discard, clears the error the server gave the field.
  // The first run is skipped: a field mounted after a failed save (e.g. in a section the error
  // expanded) must keep its error.
  useEffect(() => {
    if (Object.is(lastWatchedValueRef.current, value)) return;
    lastWatchedValueRef.current = value;
    clearServerFieldError(getFormHighlightScope(tab.id), field.hqlName);
  }, [value, clearServerFieldError, tab.id, field.hqlName]);

  useEffect(() => {
    if (isFormInitializing) {
      setIsSettingInitialValues(true);
    } else {
      setIsSettingInitialValues(false);
    }
  }, [isFormInitializing, setIsSettingInitialValues]);

  if (isDisplayed) {
    const isTextLong = field.column.reference === FIELD_REFERENCE_CODES.TEXT_LONG.id;
    const isMemo = field.column.reference === FIELD_REFERENCE_CODES.MEMO.id;
    const isImage = field.column.reference === FIELD_REFERENCE_CODES.IMAGE.id;
    const isRichText = field.column.reference === FIELD_REFERENCE_CODES.RICH_TEXT.id;
    const isMultiSelector = field.column.reference === FIELD_REFERENCE_CODES.MULTI_SELECTOR.id;
    const isExpandedField = isTextLong || isMemo || isImage || isRichText || isMultiSelector;
    const colspan = getFieldColspan(field);
    const rowspanFromMeta = field.obuiappRowspan != null ? ROW_SPAN_CLASS[field.obuiappRowspan] : null;
    const containerClasses = isExpandedField
      ? `${rowspanFromMeta ?? "row-span-4"} flex items-start pt-2`
      : "h-12 flex items-center";
    const layoutClasses = [
      colStart != null ? COL_START_CLASS[colStart] : undefined,
      colspan > 1 || field.obuiappColspan != null ? COL_SPAN_CLASS[colspan] : undefined,
      !isExpandedField && field.obuiappRowspan != null ? ROW_SPAN_CLASS[field.obuiappRowspan] : undefined,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div
        className={[containerClasses, layoutClasses].filter(Boolean).join(" ")}
        {...{ [FORM_FIELD_NAME_ATTRIBUTE]: field.hqlName }}
        title={field.helpComment || ""}
        aria-describedby={field.helpComment ? `${field.name}-help` : ""}
        // Bubbling, not capture: the control commits the value it holds (an autocompleted date, a math
        // expression) in its own blur, which must run before the callout reads it
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            runCallout(true);
          }
        }}
        onKeyDown={handleFieldLinkOutShortcut}>
        <FieldFullTextTooltip
          help={field.helpComment}
          className={fieldRowClass(isExpandedField)}
          data-testid={`FieldFullTextTooltip__${field.id}`}>
          <FieldLabelRow
            label={<Label field={field} data-testid="Label__38060a" />}
            mandatory={Boolean(field.isMandatory)}
            widthClassName={labelWidthClass(colspan)}
            asteriskTestId={`Asterisk__${field.id}`}
            data-testid={`FieldLabelRow__${field.id}`}
          />
          <div className={`${inputWidthClass(colspan)} relative`}>
            <GenericSelector field={field} isReadOnly={isReadOnly} data-testid="GenericSelector__38060a" />
            <CalloutHighlightOverlay
              scope={getFormHighlightScope(tab.id)}
              fieldName={field.hqlName}
              data-testid={"CalloutHighlightOverlay__" + field.id}
            />
            <ServerFieldErrorOverlay
              scope={getFormHighlightScope(tab.id)}
              fieldName={field.hqlName}
              data-testid={`ServerFieldErrorOverlay__${field.id}`}
            />
          </div>
        </FieldFullTextTooltip>
      </div>
    );
  }
  return <input type="hidden" {...register(field.hqlName)} />;
};

const BaseSelector = memo(BaseSelectorComp);
export { BaseSelector };
export default BaseSelector;
