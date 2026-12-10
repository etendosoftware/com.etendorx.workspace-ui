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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import type { ToolbarButtonMetadata } from "./types";
import { logger } from "@/utils/logger";
import { useTabContext } from "@/contexts/tab";
import { useSelectedRecords } from "@/hooks/useSelectedRecords";
import useFormFields from "@/hooks/useFormFields";
import { compileExpression } from "@/components/Form/FormView/selectors/BaseSelector";
import { lazyContextByKey } from "@/utils/evaluation/lazyContext";
import { collectExpressionDependencies } from "@/utils/expressions/dependencies";
import { useTabFormValues } from "@/hooks/useTabFormValues";
import { SELECTION_SETTLE_MS, useSettledValue } from "@/hooks/useSettledValue";
import { useCurrentWindowIdentifier } from "@/contexts/CurrentWindowContext";
import { useWindowStore } from "@/stores/windowStore";
import { TAB_MODES } from "@/utils/url/constants";
import { useUserStore } from "@/stores/userStore";
import type { ProcessButton } from "@/components/ProcessModal/types";
import { getWindowIdFromIdentifier } from "@/utils/window/utils";
import {
  fetchFormInitialization,
  buildFormInitializationPayload,
  buildFormInitializationParams,
  buildRecordContextValues,
} from "@/utils/hooks/useFormInitialization/utils";
import { FormMode } from "@workspaceui/api-client/src/api/types";
import { toClassicBoolean } from "@/utils/toClassicBoolean";
import { getEvaluationContext } from "@/utils/evaluation/sharedEvaluationContext";
import { registerSessionReset } from "@/utils/session/resetSessionState";
import { buttonNeedsContext } from "@/utils/toolbar/process-button/utils";
import { collectReadOnlyButtonIds } from "@/utils/toolbar/process-button/readOnlyLogic";
import { useRefetchCount } from "@/contexts/datasourceContext";

// NOTE: this need a fix in the future
// Save the same toolbar for the same windowIdentifier using the windowIdentifierentifier
// This is a problem because save multiple instances of the same toolbar
const toolbarCache = new Map<string, ToolbarButtonMetadata[]>();
// Cached per window identifier, which the next user reuses: a logout must not serve these buttons
registerSessionReset(() => toolbarCache.clear());

/**
 * List of process column names that should NOT allow multiple selections
 * despite having isMultiRecord: true in metadata.
 *
 * These are processes that are incorrectly configured in the backend.
 * TODO: These should be fixed in Etendo Classic metadata by setting isMultiRecord = false
 */
// Empty by design: Add Payment (the only former entry) moved to the generic
// metadata-driven mechanism, so it is no longer forced single-record here. The
// generic guard is kept for any future backend-misconfigured `isMultiRecord` process.
const SINGLE_RECORD_ONLY_PROCESSES = new Set<string>();

const EMPTY_AUX_INPUTS: Record<string, string> = {};

export function useToolbar(windowIdentifier: string, tabId?: string) {
  const cacheKey = `${windowIdentifier}-${tabId || "default"}`;
  const [toolbar, setToolbar] = useState<ToolbarButtonMetadata[] | null>(() => toolbarCache.get(cacheKey) || null);
  const [loading, setLoading] = useState(!!windowIdentifier && !toolbarCache.has(cacheKey));
  const [error, setError] = useState<Error | null>(null);

  const session = useUserStore((s) => s.session);
  const { tab, parentRecord, parentTab, auxiliaryInputs } = useTabContext();
  const selectedItems = useSelectedRecords(tab);
  const {
    fields: { actionFields },
  } = useFormFields(tab);

  // Form values the buttons' display and read-only logic read, plus their identifiers (the context treats a
  // FK whose identifier is "" as cleared): editing any other field does not re-evaluate them.
  const buttonLogicDependencies = useMemo(
    () =>
      collectExpressionDependencies(
        Object.values(actionFields).flatMap((button) => [
          button.displayLogicExpression,
          button.readOnlyLogicExpression,
        ]),
        tab?.fields
      ),
    [actionFields, tab?.fields]
  );
  const formValues = useTabFormValues(buttonLogicDependencies);

  // Toolbar-local auxiliary inputs and session attributes fetched for the selection in table view, tagged
  // with the record they belong to. Kept separate from TabContext.auxiliaryInputs so it doesn't
  // interfere with form view.
  const [toolbarAux, setToolbarAux] = useState<{ recordId: string | null; values: Record<string, string> }>({
    recordId: null,
    values: {},
  });
  // Tracks the record ID and grid refetch for which toolbarAux was last fetched.
  const lastFetchedAuxIdRef = useRef<string | null>(null);

  // Like Classic's toolbar refresh, the context of the last selected record is shared by every selected one.
  const contextRecord = selectedItems.at(-1) ?? null;
  const contextRecordId = contextRecord ? String(contextRecord.id) : null;
  // Moving fast over records fetches the first and the last one only (Classic waits the same pause).
  const settledSelectedId = useSettledValue(contextRecordId, SELECTION_SETTLE_MS);
  // Like Classic, refreshing the grid (toolbar Refresh, a process that ended) reads the context again: a
  // process can change it (e.g. a line got matched) without changing the record's own values.
  const refetchCount = useRefetchCount(tab?.id);
  const auxFetchKey = contextRecordId === null ? null : `${contextRecordId}#${refetchCount}`;
  // The form's own initialization provides the auxiliary inputs in form view.
  // The window store is keyed by the identifier of the window this toolbar lives in.
  const currentWindowIdentifier = useCurrentWindowIdentifier();
  const isFormView = useWindowStore(
    (s) => s.windows[currentWindowIdentifier]?.tabs[tabId ?? ""]?.form?.mode === TAB_MODES.FORM
  );
  // Until the selected record's own values arrive, the Classic === '' fallback applies.
  const toolbarAuxInputs = toolbarAux.recordId === contextRecordId ? toolbarAux.values : EMPTY_AUX_INPUTS;

  // When records are selected, lazily fetch the auxiliary inputs and session attributes of the last one so
  // that display and read-only logic referencing context.* (e.g. context.APRM_OrderIsPaid,
  // context.AD_ROLE_ID) can be evaluated correctly in both table view and form view.
  // In form view, TabContext.auxiliaryInputs (set by FormView) takes priority, so nothing is fetched.
  useEffect(() => {
    // Wait until the selection has settled on this record.
    if (isFormView || settledSelectedId !== contextRecordId) return;
    // Already have fresh data for this record and refetch — nothing to do.
    if (auxFetchKey === lastFetchedAuxIdRef.current) return;
    lastFetchedAuxIdRef.current = auxFetchKey;

    if (!contextRecord || !contextRecordId) return;

    // Only fetch if at least one process button has context-dependent display or read-only logic.
    if (!Object.values(actionFields).some(buttonNeedsContext)) return;

    const entityKeyColumn = Object.values(tab.fields).find((f) => f?.column?.keyColumn);
    if (!entityKeyColumn) return;

    const params = buildFormInitializationParams({
      tab,
      mode: FormMode.EDIT,
      recordId: contextRecordId,
      parentId: parentRecord?.id ? String(parentRecord.id) : null,
    });

    const payload = buildFormInitializationPayload(
      tab,
      FormMode.EDIT,
      {},
      entityKeyColumn,
      contextRecord as Record<string, unknown>
    );

    const capturedId = contextRecordId;
    const capturedKey = auxFetchKey;
    fetchFormInitialization(params, payload)
      .then((data) => {
        // Discard response if a different record was selected (or the grid refetched) while fetching.
        if (lastFetchedAuxIdRef.current !== capturedKey) return;
        // Classic's context holds the auxiliary inputs, with their own types, and the session attributes of
        // the record, which win on duplicate names.
        setToolbarAux({ recordId: capturedId, values: buildRecordContextValues(data) });
      })
      .catch((err) => logger.warn("Toolbar aux inputs fetch failed:", err));
  }, [contextRecordId, auxFetchKey, settledSelectedId, isFormView, contextRecord, actionFields, tab, parentRecord]);

  // Effective auxiliary inputs for display logic evaluation.
  // TabContext.auxiliaryInputs (form view / callouts) takes priority over the toolbar fetch.
  const effectiveAuxInputs = useMemo(
    () => ({ ...toolbarAuxInputs, ...auxiliaryInputs }),
    [toolbarAuxInputs, auxiliaryInputs]
  );

  const { processButtons, readOnlyProcessButtonIds } = useMemo(() => {
    const buttons = Object.values(actionFields) || [];
    // One context per selected record, built the first time a button needs it and shared by the
    // rest. Built inside each button's try below, so a failed build keeps that button's fallback.
    const contextForRecord = lazyContextByKey((record: Record<string, unknown>) =>
      getEvaluationContext({
        values: { ...record, ...formValues },
        fields: tab.fields,
        auxiliaryInputs: effectiveAuxInputs,
        parentValues: parentRecord || undefined,
        parentFields: parentTab?.fields,
        context: session,
        defaultValue: "",
        windowId: tab.window,
      })
    );
    const visibleButtons = buttons.filter((button) => {
      if (!button.displayed) return false;
      if (selectedItems?.length === 0) return false;

      // Check if process allows multiple selections
      // Trust isMultiRecord from backend, but check exceptions list for misconfigured processes
      const isInExceptionList = SINGLE_RECORD_ONLY_PROCESSES.has(button.columnName);
      const allowsMultipleSelections = button?.processDefinition?.isMultiRecord && !isInExceptionList;

      if (selectedItems?.length > 1 && !allowsMultipleSelections) {
        return false;
      }
      if (!button.displayLogicExpression) return true;

      const compiledExpr = compileExpression(button.displayLogicExpression);
      try {
        const checkRecord = (record: Record<string, unknown>) => {
          const smartContext = contextForRecord(record);
          return toClassicBoolean(compiledExpr(smartContext, smartContext, tab.window));
        };

        // For multi-record processes: ALL selected records must satisfy the condition
        // For single-record processes: AT LEAST ONE record must satisfy the condition
        const result = allowsMultipleSelections ? selectedItems.every(checkRecord) : selectedItems.some(checkRecord);
        return result;
      } catch (error) {
        console.error(`Error evaluating displayLogic for ${button.columnName}:`, error);
        return true;
      }
    }) as ProcessButton[];
    // Shown but disabled while their read-only logic is true, evaluated with the same context as display logic.
    return {
      processButtons: visibleButtons,
      readOnlyProcessButtonIds: collectReadOnlyButtonIds(visibleButtons, selectedItems, contextForRecord, tab.window),
    };
  }, [actionFields, selectedItems, session, tab, parentRecord, parentTab, effectiveAuxInputs, formValues]);

  const fetchToolbar = useCallback(async () => {
    if (!windowIdentifier) return;

    const cachedData = toolbarCache.get(cacheKey);
    const toolbarHasWindowsAttribute = cachedData?.some((button) => !!button.windows);
    if (cachedData && toolbarHasWindowsAttribute) {
      setToolbar(cachedData);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const data = (await Metadata.getToolbar()) as ToolbarButtonMetadata[];

      toolbarCache.set(cacheKey, data);
      setToolbar(data);
    } catch (error) {
      logger.warn(error);

      setError(error instanceof Error ? error : new Error("Failed to fetch toolbar"));
    } finally {
      setLoading(false);
    }
  }, [windowIdentifier, cacheKey]);

  const buttons: ToolbarButtonMetadata[] = useMemo(() => {
    const windowId = getWindowIdFromIdentifier(windowIdentifier);
    const filteredButtons =
      toolbar?.filter((button) => {
        if (!button.windows || button.windows.length === 0) {
          return true;
        }
        return button.windows.some((window) => window.id === windowId);
      }) ?? [];
    return filteredButtons;
  }, [toolbar, windowIdentifier]);

  useEffect(() => {
    if (windowIdentifier) {
      fetchToolbar();
    }
  }, [windowIdentifier, fetchToolbar]);

  const clearCache = useCallback(() => {
    toolbarCache.delete(cacheKey);
  }, [cacheKey]);

  const refetch = useCallback(async () => {
    clearCache();
    await fetchToolbar();
  }, [clearCache, fetchToolbar]);

  return {
    loading,
    error,
    buttons,
    processButtons,
    readOnlyProcessButtonIds,
    refetch,
  };
}
