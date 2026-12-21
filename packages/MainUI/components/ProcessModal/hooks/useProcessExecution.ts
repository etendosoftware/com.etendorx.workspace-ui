/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License. You may obtain a copy of the License at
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

/**
 * @fileoverview useProcessExecution — hook that encapsulates the 4 execution paths
 * (window reference, direct Java, string function, report-and-process), response
 * parsing helpers, success/close handling, and tab navigation.
 */

import { CLASSIC_VALIDATION_FAILED } from "@/utils/processes/definition/hookConventions";
import React, { useCallback, useRef } from "react";
import { toast } from "sonner";
import type { UseFormReturn } from "react-hook-form";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { ReadonlyURLSearchParams } from "next/navigation";
import type { ExecuteProcessResult } from "@/app/actions/process";
import { revalidateDopoProcess } from "@/app/actions/revalidate";
import { buildProcessPayload } from "@/utils";
import { executeStringFunction } from "@/utils/functions";
import { buildProcessParameters } from "@/utils/process/processPayloadMapper";
import {
  BUTTON_LIST_REFERENCE_ID,
  PROCESS_DEFINITION_DATA,
  WINDOW_SPECIFIC_KEYS,
} from "@/utils/processes/definition/constants";
import { logger } from "@/utils/logger";
import { useTranslation } from "@/hooks/useTranslation";
import { parseSmartClientMessage } from "../moduleComponents/processModalUtils";
import { getNewWindowIdentifier } from "@/utils/window/utils";
import { setWindowInUrl } from "@/utils/url/utils";
import { findWindowToReplace, runReplacingWindow } from "@/utils/window/showWindow";
import { ToastContent } from "@/components/ToastContent";
import type { Tab, ProcessParameter, EntityData } from "@workspaceui/api-client/src/api/types";
import { normalizeGridValues } from "@/utils/process/gridNormalization";
import { PRE_SUBMIT_OUTCOME, resolvePreSubmitOutcome } from "../utils/preSubmitOutcome";
import { shouldRetryAfterProcess } from "../utils/processResponseFlags";
import {
  type DispatchedAction,
  dispatchResponseActions,
  findFirstMessage,
  findFirstOpenDirectTab,
  type ProcessActionMessage,
  readDispatchableResponseActions,
  RESPONSE_ACTION_KEYS,
} from "../utils/responseActionDispatcher";
import { readReturnedMessage, resolveDefaultMsgType } from "../utils/processReturnMessage";
import {
  dispatchBuiltinAction,
  dispatchProcessReturnActions,
} from "@/utils/processes/definition/actionDispatcherStore";
import { isOpenUrlIntent, parseOpenUrlPayload } from "@/utils/processes/definition/openUrl";
import {
  createFormHandle,
  createViewProxy,
  type CallerField,
  type FieldController,
  type GridResolver,
  type ViewController,
  type ViewData,
} from "@/utils/processes/definition/scriptProxies";
import { shouldRunProcessLifecycleHooks } from "@/utils/processes/definition/processLifecycle";
import { messageBar } from "@/utils/processes/definition/messageBarStore";
import { isManualProcess } from "@/utils/processes/definition/pickAndExecute";
import { isCloseModalResult } from "@/utils/processes/definition/directExecute";
import { sessionAwareFetch } from "@/utils/session/sessionAwareFetch";

// ---------------------------------------------------------------------------
// Internal types for response action shapes
// ---------------------------------------------------------------------------

interface ExtractedMessage {
  message: unknown;
  messageType: string | undefined;
  /** Server-supplied message title; Classic shows it even when the message has no text. */
  title?: string;
  isHtml: boolean;
  linkTabId?: string;
  linkRecordId?: string;
}

// ---------------------------------------------------------------------------
// Pure helpers for executeJavaProcess
// ---------------------------------------------------------------------------

/** Registry-first dispatcher of the OB shim (`OB.Utilities.Action.executeJSON`). */
type ActionExecuteJSON = (jsonArray: unknown, threadId?: unknown, delay?: number, processView?: unknown) => void;

/**
 * Reads `OB.Utilities.Action.executeJSON` from the shared script context. The
 * same per-modal OB shim instance that `onLoad` used to register process actions
 * (e.g. `showVATGrid`) is reachable here, so dispatching the kernel response
 * through it runs those registered actions plus the built-in ones.
 */
const getActionExecuteJSON = (ctx: Record<string, unknown>): ActionExecuteJSON | undefined =>
  (ctx.OB as { Utilities?: { Action?: { executeJSON?: ActionExecuteJSON } } } | undefined)?.Utilities?.Action
    ?.executeJSON;

const KERNEL_ENDPOINT = "/api/erp/org.openbravo.client.kernel";

/** Request parameter the classic report handler (`BaseReportActionHandler`) reads the Report Definition id from. */
export const REPORT_ID_PARAM = "reportId";

/** Value Classic posts as `reportId` in multipart requests when the process is not a report. */
const NO_REPORT_ID = "null";

export const buildKernelEndpoint = (args: {
  processId?: string;
  windowId?: string | number;
  javaClassName?: string;
  reportId?: string;
}): string => {
  const qs = new URLSearchParams();
  if (args.processId) qs.set("processId", args.processId);
  if (args.windowId !== undefined && args.windowId !== null && args.windowId !== "") {
    qs.set("windowId", String(args.windowId));
  }
  if (args.javaClassName) qs.set("_action", args.javaClassName);
  if (args.reportId) qs.set(REPORT_ID_PARAM, args.reportId);
  return `${KERNEL_ENDPOINT}?${qs.toString()}`;
};

/**
 * Client-side deadline for report executions. Matches the classic UI, where the SmartClient RPC call
 * times out after 240 s, so the modal never waits indefinitely on a request the server or proxy cut.
 */
export const REPORT_EXECUTION_TIMEOUT_MS = 240_000;

/** Fetches `url`, throws on non-2xx, returns parsed JSON or null when body is not JSON. */
const fetchAndParseJson = async (url: string, init: RequestInit): Promise<unknown> => {
  // The modal shows the failure as the process result.
  const response = await sessionAwareFetch(url, { ...init, handlesOwnError: true });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Execution failed");
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// Param / return types
// ---------------------------------------------------------------------------

export interface UseProcessExecutionParams {
  // Process identity
  processId: string;
  javaClassName: string | undefined;
  /**
   * Report Definition id of an `OBUIAPP_Report` process. Sent as the `reportId`
   * request parameter (as Classic does); absent for every other process.
   */
  reportId?: string;
  windowId: string | number;
  tabId: string;
  /** Body of the onProcess hook, evaluated as a function expression on submit. */
  onProcessBody: string | null | undefined;
  /**
   * Pre-compiled onRefresh hook. Attached to the view-arg passed
   * to the string function so migrated code can call view.onRefreshFunction(view)
   * exactly like classic SmartClient does.
   */
  onRefreshFunction: ((view: unknown) => unknown) | undefined;
  // Context
  tab: Tab | undefined;
  /** Forwarded launcher field; present only for nested (script-launched) opens. */
  callerField?: CallerField;
  /** `externalParams` of a nested launch, added to the execution `_params` (Classic parity). */
  externalParams?: Record<string, unknown>;
  record: EntityData | undefined;
  initialState: Record<string, any> | undefined;
  selectedRecords: EntityData[];
  /**
   * Script context shared by every hook ({ Metadata, ...processScriptContext } plus the runner of the hooks
   * bound to module scripts). Used as the onProcess injection context.
   */
  scriptContext: Record<string, unknown>;
  /** View-level bridge + read-only data, so onProcess's second arg is the canonical view. */
  viewController?: ViewController;
  viewData?: ViewData;
  fieldController?: FieldController;
  /** Resolves `view.theForm.getItem('<param>').canvas.viewGrid` inside onProcess. */
  gridResolver?: GridResolver;
  // biome-ignore lint/suspicious/noExplicitAny: button shape varies by process type
  button: any;
  parameters: Record<string, ProcessParameter>;
  form: UseFormReturn<any>;
  // Auth
  token: string | undefined;
  getCsrfToken: () => string;
  // Navigation
  router: AppRouterInstance;
  searchParams: ReadonlyURLSearchParams;
  isRecoveryLoading: boolean;
  triggerRecovery: () => void;
  onClose: () => void;
  onSuccess: (() => void) | undefined;
  keepOpenOnSuccess?: boolean;
  // Payload builders (from useProcessPayload)
  getMergedProcessValues: (extra?: Record<string, any>) => Record<string, any>;
  /** The grid parameters' current values, exposed through the onProcess `view.getContextInfo()`. */
  getPopulatedGrids?: () => Record<string, unknown>;
  getRecordIds: () => string[];
  buildProcessSpecificFields: (id: string) => Record<string, unknown>;
  buildWindowSpecificFields: (windowId: string | number) => Record<string, unknown>;
  getMappedFormValues: () => Record<string, any>;
  resolveDocAction: (fv: Record<string, any>) => void;
  // Execution state
  hasWindowReference: boolean;
  availableButtons: Array<{ value: string; isFilter?: boolean }>;
  isPending: boolean;
  shouldTriggerSuccess: boolean;
  startTransition: (fn: () => Promise<void>) => void;
  // State setters
  setResult: (result: ExecuteProcessResult | null) => void;
  setLoading: (loading: boolean) => void;
  setParameters: (params: any) => void;
  setShouldTriggerSuccess: (value: boolean) => void;
  setGridRefreshKey: (fn: (prev: number) => number) => void;
  /** Original button.processDefinition.parameters — used to reset on close */
  initialParameters: Record<string, ProcessParameter>;
  /** File objects from Upload File parameters, keyed by parameter dBColumnName */
  fileParams: Record<string, File>;
}

export interface UseProcessExecutionReturn {
  executeJavaProcess: (payload: any, logContext?: string) => Promise<void>;
  handleWindowReferenceExecute: (actionValue?: string) => Promise<void>;
  handleDirectJavaProcessExecute: (actionValue?: string) => Promise<void>;
  handleExecute: (actionValue?: string) => Promise<void>;
  handleReportProcessExecute: () => Promise<void>;
  handleSuccessClose: (triggerSuccess?: boolean) => void;
  handleNavigateToTab: (tabId: string, recordId: string) => Promise<void>;
  parseProcessResponse: (res: ExecuteProcessResult) => ExecuteProcessResult;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useProcessExecution({
  processId,
  javaClassName,
  reportId,
  windowId,
  tabId,
  onProcessBody,
  onRefreshFunction,
  tab,
  callerField,
  externalParams,
  record,
  initialState,
  selectedRecords,
  scriptContext,
  viewController,
  viewData,
  fieldController,
  gridResolver,
  button,
  parameters,
  form,
  token,
  getCsrfToken,
  router,
  searchParams,
  isRecoveryLoading,
  triggerRecovery,
  onClose,
  onSuccess,
  keepOpenOnSuccess,
  getMergedProcessValues,
  getPopulatedGrids,
  getRecordIds,
  buildProcessSpecificFields,
  buildWindowSpecificFields,
  getMappedFormValues,
  resolveDocAction,
  hasWindowReference,
  availableButtons,
  isPending,
  shouldTriggerSuccess,
  startTransition,
  setResult,
  setLoading,
  setParameters,
  setShouldTriggerSuccess,
  setGridRefreshKey,
  initialParameters,
  fileParams,
}: UseProcessExecutionParams): UseProcessExecutionReturn {
  const { t } = useTranslation();

  // -------------------------------------------------------------------------
  // Response parsing
  // -------------------------------------------------------------------------

  const extractMessageFromProcessView = useCallback((res: ExecuteProcessResult): ExtractedMessage | null => {
    const actions: DispatchedAction[] = dispatchResponseActions(res.data);
    const message = findFirstMessage(actions);
    // Prefer the structured `openDirectTab` action over the legacy SmartClient
    // HTML link parser. The fallback still kicks in when the handler embeds
    // `openDirectTab('TAB','REC')` inside the message HTML (older handlers).
    const structuredOpenDirectTab = findFirstOpenDirectTab(actions);

    if (message) {
      const rawMsg = message.payload.msgText || "";
      const parsedHtml = parseSmartClientMessage(rawMsg);
      return {
        message: rawMsg || parsedHtml.text,
        messageType: message.payload.msgType,
        title: message.payload.msgTitle || undefined,
        isHtml: /<[a-z][\s\S]*>/i.test(rawMsg),
        linkTabId: structuredOpenDirectTab?.tabId ?? parsedHtml.tabId,
        linkRecordId: structuredOpenDirectTab?.recordId ?? parsedHtml.recordId,
      };
    }

    const smartclientSayAction = actions.find(
      (a): a is Extract<DispatchedAction, { kind: "smartclientSay" }> => a.kind === "smartclientSay"
    );
    if (smartclientSayAction?.payload.message) {
      return {
        message: smartclientSayAction.payload.message,
        messageType: "success",
        isHtml: true,
      };
    }

    return null;
  }, []);

  const extractMessageFromData = useCallback((res: ExecuteProcessResult): ExtractedMessage => {
    if (res.data?.response?.error) {
      return {
        message: res.data.response.error.message,
        messageType: "error",
        isHtml: false,
      };
    }

    if (res.data && typeof res.data === "object" && "text" in res.data) {
      return {
        message: res.data.text,
        messageType: res.data.severity || "success",
        isHtml: false,
      };
    }

    const potentialMessage = res.data?.message || res.data?.msgText || res.data?.responseMessage;

    // Classic `handleResponse` shows any returned `message` object, with its title and its text when
    // it has one: a success answered with only a title ("Success") is still shown.
    if (potentialMessage && typeof potentialMessage === "object") {
      const text = potentialMessage.text ?? potentialMessage.msgText;
      const title = potentialMessage.title ?? potentialMessage.msgTitle;
      return {
        message: text,
        title: typeof title === "string" && title.length > 0 ? title : undefined,
        messageType: potentialMessage.severity || potentialMessage.msgType || "success",
        isHtml: false,
      };
    }

    return {
      message: potentialMessage,
      messageType: res.data?.msgType || res.data?.messageType || (res.success ? "success" : "error"),
      isHtml: false,
    };
  }, []);

  const parseProcessResponse = useCallback(
    (res: ExecuteProcessResult): ExecuteProcessResult => {
      const viewMessage = extractMessageFromProcessView(res);
      const {
        message,
        messageType,
        title: messageTitle,
        isHtml,
        linkTabId: msgLinkTabId,
        linkRecordId: msgLinkRecordId,
      } = viewMessage || extractMessageFromData(res);

      // When no message action is present (extractMessageFromProcessView returned null),
      // openDirectTab may still be in responseActions — capture it directly so auto-nav fires.
      const standaloneOpenTab = viewMessage ? null : findFirstOpenDirectTab(dispatchResponseActions(res.data));

      return {
        success: res.success && messageType === "success",
        data: message,
        error: messageType !== "success" ? (message as string | undefined) || res.error : undefined,
        isHtml: isHtml || false,
        messageType,
        messageTitle,
        linkTabId: msgLinkTabId ?? standaloneOpenTab?.tabId,
        linkRecordId: msgLinkRecordId ?? standaloneOpenTab?.recordId,
      };
    },
    [extractMessageFromProcessView, extractMessageFromData]
  );

  // -------------------------------------------------------------------------
  // Tab navigation (for openDirectTab warning links)
  // -------------------------------------------------------------------------

  const handleNavigateToTab = useCallback(
    async (targetTabId: string, recordId: string) => {
      if (isRecoveryLoading) return;
      try {
        const res = await sessionAwareFetch(`/api/erp/meta/tab/${targetTabId}?language=en_US`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          // A failure falls back to opening the tab directly.
          handlesOwnError: true,
        });
        const tabData = await res.json();
        const resolvedWindowId = tabData?.window || tabData?.windowId || targetTabId;
        setResult(null);
        onClose();
        const newWindowIdentifier = getNewWindowIdentifier(resolvedWindowId);
        // As classic, an open instance of the window is replaced instead of opening it twice (AllowMultiTab)
        const replacedIdentifier = findWindowToReplace(resolvedWindowId);
        runReplacingWindow(replacedIdentifier, () => {
          triggerRecovery();
          const newUrlParams = setWindowInUrl(searchParams, replacedIdentifier, {
            windowIdentifier: newWindowIdentifier,
            tabId: targetTabId,
            recordId,
          });
          router.replace(`window?${newUrlParams}`);
        });
      } catch (e) {
        logger.warn("[ProcessDefinitionModal] Tab navigation failed, falling back", e);
        window.location.href = `/window?wi_0=${targetTabId}_${Date.now()}&ri_0=${recordId}`;
      }
    },
    [token, isRecoveryLoading, triggerRecovery, searchParams, router, onClose, setResult]
  );

  // -------------------------------------------------------------------------
  // Success / close handling
  // -------------------------------------------------------------------------

  const handleSuccessClose = useCallback(
    (triggerSuccess?: boolean) => {
      if (isPending) return;

      const shouldRefresh = triggerSuccess || shouldTriggerSuccess;
      if (shouldRefresh) {
        onSuccess?.();
      }

      setShouldTriggerSuccess(false);
      setResult(null);

      if (keepOpenOnSuccess) {
        setGridRefreshKey((prev) => prev + 1);
        return;
      }

      setLoading(true);
      setParameters(initialParameters);
      onClose();
    },
    [
      initialParameters,
      isPending,
      keepOpenOnSuccess,
      onClose,
      shouldTriggerSuccess,
      onSuccess,
      setResult,
      setLoading,
      setParameters,
      setShouldTriggerSuccess,
      setGridRefreshKey,
    ]
  );

  const showProcessToast = useCallback(
    (params: {
      isSuccess: boolean;
      message: string;
      /**
       * The server's own message title (Classic's second `setMessage` argument).
       * Callers that have none omit it and keep the generic heading below.
       */
      title?: string;
      linkTabId?: string;
      linkRecordId?: string;
    }) => {
      const { isSuccess, message, linkTabId, linkRecordId } = params;
      const toastFn = isSuccess ? toast.success : toast.warning;
      const title = params.title || (isSuccess ? t("process.completedSuccessfully") : t("process.warning"));

      const parsed =
        typeof message === "string"
          ? parseSmartClientMessage(message)
          : { text: message, tabId: undefined, recordId: undefined };

      toastFn(title, {
        description: React.createElement(ToastContent, {
          message: parsed.text || message,
          linkTabId: linkTabId || parsed.tabId,
          linkRecordId: linkRecordId || parsed.recordId,
          onNavigate: handleNavigateToTab,
          "data-testid": "ToastContent__761503",
        } as any),
        duration: linkTabId || parsed.tabId ? Number.POSITIVE_INFINITY : 5000,
      });
    },
    [t, handleNavigateToTab]
  );

  // -------------------------------------------------------------------------
  // Core Java servlet execution
  // -------------------------------------------------------------------------

  const buildMultipartRequest = useCallback(
    (apiUrl: string, payload: any): RequestInit => {
      const formData = new FormData();
      for (const [paramName, file] of Object.entries(fileParams)) {
        formData.append(paramName, file, file.name);
      }
      formData.append("processId", processId || "");
      formData.append(REPORT_ID_PARAM, reportId ?? NO_REPORT_ID);
      // ETP-6339: a process opened from the menu has no window. An empty windowId makes the server check the
      // access of a window that does not exist and reject the request, so it is only sent when there is one.
      if (tab?.window) formData.append("windowId", String(tab.window));
      if (payload._params) {
        for (const [paramName, file] of Object.entries(fileParams)) {
          payload._params[paramName] = `C:\\fakepath\\${(file as File).name}`;
        }
      }
      formData.append("paramValues", JSON.stringify(payload));
      return {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "X-CSRF-Token": getCsrfToken() },
        body: formData,
      };
    },
    [fileParams, processId, reportId, tab?.window, token, getCsrfToken]
  );

  const buildJsonRequest = useCallback(
    (payload: any): RequestInit => ({
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        Authorization: `Bearer ${token}`,
        "X-CSRF-Token": getCsrfToken(),
      },
      body: JSON.stringify(payload),
    }),
    [token, getCsrfToken]
  );

  const handleJavaProcessResult = useCallback(
    async (parsedResult: ReturnType<typeof parseProcessResponse>) => {
      const { messageType, messageTitle, linkTabId, linkRecordId } = parsedResult;
      if (messageType === "success" || messageType === "warning") {
        await revalidateDopoProcess();
        const message =
          typeof parsedResult.data === "string"
            ? parsedResult.data
            : parsedResult.data?.message || parsedResult.data?.msgText || "";
        setShouldTriggerSuccess(true);
        if (linkTabId) {
          // openDirectTab: navigate immediately (Classic behavior — no user click needed).
          // recordId may be absent when the handler opens the tab in grid mode.
          showProcessToast({ isSuccess: messageType === "success", message });
          onSuccess?.();
          await handleNavigateToTab(linkTabId, linkRecordId ?? "");
        } else {
          // Classic `handleResponse` shows a message only when the handler returns one (title and/or
          // text): a response without message (e.g. `{ refreshParent: true }`) closes and refreshes silently.
          if (message || messageTitle) {
            showProcessToast({
              isSuccess: messageType === "success",
              message,
              title: messageTitle,
              linkTabId,
              linkRecordId,
            });
          }
          handleSuccessClose(true);
        }
      } else {
        setResult(parsedResult);
      }
    },
    [
      revalidateDopoProcess,
      showProcessToast,
      setShouldTriggerSuccess,
      handleSuccessClose,
      setResult,
      handleNavigateToTab,
      onSuccess,
    ]
  );

  /**
   * Posts an execution payload to the process's Java handler and returns the parsed response. A
   * report execution is aborted after {@link REPORT_EXECUTION_TIMEOUT_MS} and fails with its own message.
   */
  const fetchJavaProcessResponse = useCallback(
    async (payload: unknown): Promise<unknown> => {
      const timeoutController = reportId ? new AbortController() : undefined;
      const timeoutId = timeoutController
        ? setTimeout(() => timeoutController.abort(), REPORT_EXECUTION_TIMEOUT_MS)
        : undefined;
      try {
        const apiUrl = buildKernelEndpoint({ processId, windowId: tab?.window, javaClassName, reportId });
        const hasFiles = Object.keys(fileParams).length > 0;
        const requestInit = hasFiles ? buildMultipartRequest(apiUrl, payload) : buildJsonRequest(payload);
        return await fetchAndParseJson(apiUrl, { ...requestInit, signal: timeoutController?.signal });
      } catch (error) {
        if (timeoutController?.signal.aborted) {
          throw new Error(t("process.reportTimeout"));
        }
        throw error;
      } finally {
        clearTimeout(timeoutId);
      }
    },
    [t, processId, tab?.window, javaClassName, reportId, fileParams, buildMultipartRequest, buildJsonRequest]
  );

  /**
   * Handles a Java handler response, as Classic `handleResponse` does after every
   * execution: dispatches the `responseActions`, keeps the modal open on retry, or
   * reports the result (toast + close).
   */
  const processViewRef = useRef<(() => unknown) | undefined>(undefined);
  const handleJavaProcessResponse = useCallback(
    async (resultData: unknown) => {
      const parsedResult = parseProcessResponse({ success: true, data: resultData });

      // Dispatch the server `responseActions` registry-first, mirroring the
      // classic `OB.Utilities.Action.executeJSON(responseActions)` the process
      // popup runs after every execution. This fires process-registered actions
      // (e.g. `showVATGrid`) and the built-in grid refreshes; message/navigation
      // keys are skipped because the success flow below already handles them.
      const dispatchableActions = readDispatchableResponseActions(resultData);
      if (dispatchableActions.length > 0) {
        // As Classic, the actions get the dialog's view (`paramObj._processView`).
        getActionExecuteJSON(scriptContext)?.(dispatchableActions, null, undefined, processViewRef.current?.());
      }

      // As Classic `handleResponse`, retryExecution always keeps the dialog open: the message (success included)
      // shows inside it and the user can run it again. A retry only runs the response actions: the dialog's grids
      // keep their rows and selection unless the handler asks for `refreshGridParameter`, and `refreshParent`
      // applies when it closes.
      if (shouldRetryAfterProcess(resultData)) {
        setShouldTriggerSuccess(true);
        setResult({ ...parsedResult, keepOpen: true });
        return;
      }

      await handleJavaProcessResult(parsedResult);
    },
    [scriptContext, parseProcessResponse, handleJavaProcessResult, setResult, setShouldTriggerSuccess]
  );

  const executeJavaProcess = useCallback(
    async (payload: any, logContext = "process") => {
      try {
        const resultData = await fetchJavaProcessResponse(payload);
        await handleJavaProcessResponse(resultData);
      } catch (error) {
        logger.warn(`Error executing ${logContext}:`, error);
        setResult({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
      }
    },
    [fetchJavaProcessResponse, handleJavaProcessResponse, setResult]
  );

  // -------------------------------------------------------------------------
  // Execution paths
  // -------------------------------------------------------------------------

  /** The Pick & Execute execution payload: what Done posts (and `view.executeProcess()` in its onProcess). */
  const buildWindowReferencePayload = useCallback(
    (actionValue?: string): Record<string, unknown> => {
      const buttonListParam = Object.values(parameters).find((p) => p.reference === BUTTON_LIST_REFERENCE_ID);
      const buttonParams = buttonListParam && actionValue ? { [buttonListParam.dBColumnName]: actionValue } : {};

      const mergedValues = getMergedProcessValues();
      const _basePayload = tab ? buildProcessPayload(record || {}, tab, {}, {}) : {};

      const processDefConfig = PROCESS_DEFINITION_DATA[processId as keyof typeof PROCESS_DEFINITION_DATA];
      const skipParamsLevel = processDefConfig?.skipParamsLevel;

      // Classic's OBPickAndExecuteActionHandler reads grid data from _params.grid.
      const normalizedValues = normalizeGridValues(mergedValues);

      // Classic adds the nested launch's externalParams to `_params` (`isc.addProperties(_params, externalParams)`).
      const mergedParams = { ...normalizedValues, ...buttonParams, ...externalParams };

      return {
        recordIds: getRecordIds(),
        // Classic SmartClient sends "DONE" as the default button value for Pick & Execute
        _buttonValue: actionValue || "DONE",
        // skipParamsLevel opts a process out of Classic's standard `_params` wrapper because
        // its handler reads flat top-level fields instead — but some handlers in that same
        // group (e.g. DeleteServerButton) still read from `_params`, so send both shapes
        // rather than requiring each handler's exact convention to be known upfront.
        ...(skipParamsLevel ? mergedParams : {}),
        _params: mergedParams,
        _entityName: tab?.entityName || "",
        windowId: tab?.window || "",
        ...buildProcessSpecificFields(processId),
        ...(tab?.window ? buildWindowSpecificFields(tab.window) : {}),
        ..._basePayload,
      };
    },
    [
      tab,
      record,
      processId,
      parameters,
      buildProcessSpecificFields,
      buildWindowSpecificFields,
      getMergedProcessValues,
      getRecordIds,
      externalParams,
    ]
  );

  const handleWindowReferenceExecute = useCallback(
    async (actionValue?: string) => {
      if (!processId) return;
      startTransition(async () => {
        await executeJavaProcess(buildWindowReferencePayload(actionValue), "process");
      });
    },
    [processId, executeJavaProcess, buildWindowReferencePayload, startTransition]
  );

  /**
   * Builds the standard Java-process execution payload — the new-UI counterpart
   * of Classic's `allProperties` (parent record context at the top level +
   * `_params` with the process form values + `_buttonValue` / `_entityName`).
   * Shared by the direct-Java path and the `actionHandlerCall()` reproduction
   * (`runStandardExecution`) so both send an identical request.
   */
  const buildStandardJavaPayload = useCallback(
    (actionValue?: string): Record<string, unknown> => {
      const windowConfig = windowId ? WINDOW_SPECIFIC_KEYS[windowId as string] : null;
      const extraKey = windowConfig ? { [windowConfig.key]: windowConfig.value(record) } : {};

      const buttonListParam = Object.values(parameters).find((p) => p.reference === BUTTON_LIST_REFERENCE_ID);
      const buttonParams = buttonListParam && actionValue ? { [buttonListParam.dBColumnName]: actionValue } : {};

      const processDefConfig = PROCESS_DEFINITION_DATA[processId as keyof typeof PROCESS_DEFINITION_DATA];
      const skipParamsLevel = processDefConfig?.skipParamsLevel;

      const params = getMergedProcessValues({ ...getMappedFormValues(), ...extraKey });
      const _basePayload = tab ? buildProcessPayload(record || {}, tab, {}, {}) : {};

      return {
        recordIds: getRecordIds(),
        _buttonValue: actionValue || "DONE",
        _entityName: tab?.entityName || "",
        ...(skipParamsLevel
          ? { ...params, ...buttonParams, ...externalParams }
          : { _params: { ...params, ...buttonParams, ...externalParams } }),
        ...buildProcessSpecificFields(processId),
        ..._basePayload,
      };
    },
    [
      tab,
      processId,
      windowId,
      record,
      parameters,
      getMergedProcessValues,
      getMappedFormValues,
      getRecordIds,
      buildProcessSpecificFields,
      externalParams,
    ]
  );

  /**
   * Posts the process to its Java handler in a single request, as Classic `doProcess` does.
   * A multi-record process receives every selected id in `recordIds` and its handler answers
   * with one combined result (success, error, or a warning when only some records failed).
   */
  const handleDirectJavaProcessExecute = useCallback(
    async (actionValue?: string) => {
      if (!processId || !javaClassName) return;
      startTransition(async () => {
        await executeJavaProcess(buildStandardJavaPayload(actionValue), "direct Java process");
      });
    },
    [processId, javaClassName, buildStandardJavaPayload, executeJavaProcess, startTransition]
  );

  /**
   * Faithful reproduction of Classic's `actionHandlerCall()` for migrated
   * `onProcess` scripts (`view.executeProcess()`). The platform builds the
   * standard payload and posts it to the process's configured Java class —
   * exactly as the Classic framework does — then dispatches any server
   * `responseActions` registry-first. It is intentionally side-effect-light (no
   * `setResult`/toast/retry): the returned response flows back through the
   * `onProcess` return so the modal handles the message once.
   */
  const runStandardExecution = useCallback(
    async (actionValue?: string): Promise<unknown> => {
      const apiUrl = buildKernelEndpoint({ processId, windowId: tab?.window, javaClassName, reportId });
      const resultData = await fetchAndParseJson(apiUrl, buildJsonRequest(buildStandardJavaPayload(actionValue)));

      const dispatchableActions = readDispatchableResponseActions(resultData);
      if (dispatchableActions.length > 0) {
        // As Classic, the actions get the dialog's view (`paramObj._processView`).
        getActionExecuteJSON(scriptContext)?.(dispatchableActions, null, undefined, processViewRef.current?.());
      }

      return resultData;
    },
    [processId, tab?.window, javaClassName, reportId, scriptContext, buildJsonRequest, buildStandardJavaPayload]
  );

  const extractResponseMessage = useCallback(
    (result: any): ProcessActionMessage => {
      const message = findFirstMessage(dispatchResponseActions(result));
      if (message) return message.payload;
      // The standalone `{ message: { severity, title, text } }` an Etendo handler
      // answers with — and the shape a migrated onProcess returns as
      // `{ msgType, msgTitle, msgText }` (migration guide, archetype AR-1).
      // Classic renders all three in the message bar, so the server's own title
      // and text must win over the generic texts below. When the message carries no
      // severity of its own, `resolveDefaultMsgType` decides: a handler-shaped message
      // defaults to `error` (Etendo's framework always types its answer, so an untyped
      // one comes from the legacy module idiom that only sets `severity` on success),
      // while a bare string message keeps the success default. Anything else here is
      // still success, so no currently-successful process turns into an error.
      const returnedMessage = readReturnedMessage(result);
      if (returnedMessage) return { msgType: resolveDefaultMsgType(result), ...returnedMessage };
      if (result?.severity) {
        return { msgType: result.severity, msgText: result.text };
      }
      if (result?.error) {
        return { msgType: "error", msgText: result.error.msgText || result.error };
      }
      return { msgType: "success", msgText: t("process.completedSuccessfully") };
    },
    [t]
  );

  /**
   * Builds the canonical `view` proxy passed as the onProcess second argument.
   * It carries the data fields the migrated scripts read (recordIds, windowId,
   * DocAction, …) and the full view surface (theForm, messageBar, refresh, …).
   * Shared by the standard onProcess path and the Pick&Execute pre-submit
   * validation hook so both expose an identical surface to the migrated script.
   */
  // The dialog's view for the response actions of an execution (read through a ref by the response handler above).
  processViewRef.current = () => buildOnProcessView();
  const buildOnProcessView = useCallback(
    (actionValue?: string, executeProcess: (actionValue?: string) => Promise<unknown> = runStandardExecution) => {
      const formValues = form.getValues();
      resolveDocAction(formValues);

      const completePayload = tab ? buildProcessPayload(record || {}, tab, initialState || {}, formValues) : {};

      return createViewProxy(createFormHandle(form), parameters, {
        messageBar,
        controller: fieldController,
        viewController,
        gridResolver,
        data: { ...viewData, getGridValues: getPopulatedGrids },
        // Classic `actionHandlerCall()` equivalent for migrated onProcess scripts.
        executeProcess,
        hookData: {
          _buttonValue: actionValue || "DONE",
          buttonValue: actionValue || "DONE",
          windowId: tab?.window,
          tabId: tab?.id || tabId || "",
          entityName: tab?.entityName,
          recordIds: selectedRecords?.map((r) => r.id),
          // Parity with the onLoad hookData: Manual handlers ported from Classic
          // read fields off the launching grid's selection, not just its ids
          // (e.g. `selection[0].organization` for the SII senders), which
          // `params.button.contextView.viewGrid.getSelectedRecords()` gave them.
          selectedRecords,
          // Mirrors classic SmartClient view.onRefreshFunction so migrated
          // scripts can refresh the modal grid/form after async actions. The
          // parent's refresh after a nested process closes is wired through the
          // process stack (ProcessStackHost fires the launcher's onRefreshFunction).
          onRefreshFunction,
          ...completePayload,
        },
      });
    },
    [
      form,
      resolveDocAction,
      tab,
      record,
      initialState,
      parameters,
      messageBar,
      fieldController,
      viewController,
      gridResolver,
      viewData,
      runStandardExecution,
      tabId,
      selectedRecords,
      onRefreshFunction,
      getPopulatedGrids,
    ]
  );

  /**
   * Runs the onProcess hook of a Pick&Execute / Window-Reference
   * process before Done posts, the counterpart of Classic `clientSideValidation`:
   * - calling `view.executeProcess()` is Classic `actionHandlerCall()`: it posts the
   *   Done payload, and that response is handled as any execution (no second post);
   * - returning `{ severity: 'error', text }` aborts and shows the text; an error
   *   without text aborts silently (Classic `clientSideValidationFail()`);
   * - returning anything else (e.g. `undefined`) lets the platform post.
   *
   * @returns `true` if the platform must still post, `false` otherwise.
   */
  const runPreSubmitValidation = useCallback(
    async (actionValue?: string): Promise<boolean> => {
      if (!onProcessBody) return true;
      const submission: { executed: boolean; response?: unknown } = { executed: false };
      const executeProcess = async (requestedValue?: string): Promise<unknown> => {
        const response = await fetchJavaProcessResponse(buildWindowReferencePayload(requestedValue ?? actionValue));
        submission.executed = true;
        submission.response = response;
        return response;
      };
      const processView = buildOnProcessView(actionValue, executeProcess);
      try {
        const stringFnResult = await executeStringFunction(
          onProcessBody,
          scriptContext,
          button.processDefinition,
          processView
        );
        const result = stringFnResult?.data ?? stringFnResult;
        const responseMessage = extractResponseMessage(result);
        const outcome = resolvePreSubmitOutcome({ executed: submission.executed, ...responseMessage });

        if (outcome === PRE_SUBMIT_OUTCOME.SUBMITTED) {
          await handleJavaProcessResponse(submission.response);
          return false;
        }
        if (outcome === PRE_SUBMIT_OUTCOME.ABORT) {
          // Shown once, in the message bar, as Classic does. No error result: it would render the
          // same text again as a second "Process Error" banner.
          messageBar.setMessage("error", responseMessage.msgTitle ?? null, responseMessage.msgText ?? "");
        }
        return outcome === PRE_SUBMIT_OUTCOME.PROCEED;
      } catch (error) {
        logger.warn("Error in Pick&Execute pre-submit validation:", error);
        messageBar.setMessage("error", null, error instanceof Error ? error.message : "Unknown error");
        return false;
      }
    },
    [
      buildOnProcessView,
      onProcessBody,
      scriptContext,
      button.processDefinition,
      extractResponseMessage,
      messageBar,
      fetchJavaProcessResponse,
      buildWindowReferencePayload,
      handleJavaProcessResponse,
    ]
  );

  const handleExecute = useCallback(
    async (actionValue?: string) => {
      const actionButton = availableButtons.find((b) => b.value === actionValue);
      if (actionButton?.isFilter) {
        setGridRefreshKey((prev) => prev + 1);
        return;
      }

      setResult(null);
      if (hasWindowReference) {
        // Run the migrated pre-submit onProcess validation (if any) before
        // posting to the Java handler. Previously the hook was never
        // evaluated for P&E/Window-Reference processes (the early return below).
        if (onProcessBody && shouldRunProcessLifecycleHooks({ tab, callerField })) {
          const canProceed = await runPreSubmitValidation(actionValue);
          if (!canProceed) return; // message already shown; do not submit
        }
        await handleWindowReferenceExecute(actionValue);
        return;
      }

      if (!onProcessBody && javaClassName) {
        // A Manual process's Handler is a classic client-side JS namespace
        // (OB.AEATSII.send, …), not a Java ActionHandler, so posting it to the
        // kernel as `_action` always fails. Report the missing migration in the
        // in-modal banner instead of surfacing a raw server error.
        if (isManualProcess(button.processDefinition)) {
          messageBar.setMessage("error", null, t("process.manualProcessNotMigrated"));
          return;
        }
        await handleDirectJavaProcessExecute(actionValue);
        return;
      }

      if (!onProcessBody || !shouldRunProcessLifecycleHooks({ tab, callerField })) return;

      startTransition(async () => {
        // The onProcess second argument is the canonical view (see buildOnProcessView).
        const processView = buildOnProcessView(actionValue);

        try {
          const stringFnResult = await executeStringFunction(
            onProcessBody,
            // Shared hook context: OB is a single instance per modal.
            scriptContext,
            button.processDefinition,
            processView
          );

          // A Classic onProcess that called clientSideValidationFail(): nothing runs and the dialog stays open, with
          // the message the script showed, if any.
          if (stringFnResult === CLASSIC_VALIDATION_FAILED) {
            return;
          }

          const result = stringFnResult?.data ?? stringFnResult;

          // Dispatch the non-message response actions (refreshGrid,
          // refreshGridParameter, setSelectorValueFromRecord, report) before the
          // success-close runs and possibly unmounts the modal. The message and
          // openDirectTab kinds are intentionally left to the flow below.
          dispatchProcessReturnActions(result);

          // An `openUrl` return is a hand-off, not a process outcome: it carries
          // no message, so letting it fall through would render it as a failure.
          const openUrlPayload = parseOpenUrlPayload(result);
          if (openUrlPayload) {
            dispatchBuiltinAction(RESPONSE_ACTION_KEYS.OPEN_URL, openUrlPayload);
            return;
          }

          // The script asked for a hand-off but supplied no URL — typically because
          // the handler answered with an error the script did not inspect. Falling
          // through would reach the generic success default below and tell the user
          // the process worked while nothing opened at all.
          if (isOpenUrlIntent(result)) {
            setResult({ success: false, error: t("process.openUrlMissingUrl") });
            return;
          }

          // Classic `closeProcessPopup()`: the script decided nothing happened
          // (typically a declined confirm), so dismiss instead of reporting.
          if (isCloseModalResult(result)) {
            onClose();
            return;
          }

          const responseMessage = extractResponseMessage(result);

          const msgType = responseMessage.msgType;
          const isSuccess = msgType === "success";
          const isWarning = msgType === "warning";

          if (isSuccess || isWarning) {
            const message = responseMessage.msgText || t("process.completedSuccessfully");

            showProcessToast({
              isSuccess,
              message,
              // Classic titled the message bar with the server's own title; the
              // generic heading only applies when the response carries none.
              title: responseMessage.msgTitle,
              linkTabId: (result as any)?.linkTabId,
              linkRecordId: (result as any)?.linkRecordId,
            });

            setShouldTriggerSuccess(true);
            handleSuccessClose(true);
          } else {
            // Classic has a single message bar: the returned error replaces what the script showed while it ran
            // (such as a "Processing" message), so the two never stack.
            messageBar.hide();
            setResult({ success: false, data: responseMessage, error: responseMessage.msgText });
          }
        } catch (error) {
          logger.warn("Error executing process:", error);
          setResult({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
        }
      });
    },
    [
      hasWindowReference,
      handleWindowReferenceExecute,
      handleDirectJavaProcessExecute,
      runPreSubmitValidation,
      buildOnProcessView,
      onProcessBody,
      javaClassName,
      tab,
      callerField,
      button.processDefinition,
      scriptContext,
      availableButtons,
      setResult,
      setGridRefreshKey,
      setShouldTriggerSuccess,
      handleSuccessClose,
      startTransition,
      t,
      extractResponseMessage,
      showProcessToast,
      onClose,
    ]
  );

  const handleReportProcessExecute = useCallback(async () => {
    startTransition(async () => {
      try {
        const formValues = form.getValues();
        const rawParameters = buildProcessParameters(formValues, parameters);
        // Only send parameters that are explicitly defined in the process schema.
        // Etendo form state may contain internal/meta fields (e.g. responseActions,
        // refreshParent, _processId) that are not valid process parameters and cause
        // backend constraint violations (ADParameter.string max 60 chars).
        const validColumns = new Set(
          Object.values(parameters)
            .map((p) => p.dBColumnName)
            .filter(Boolean)
        );
        const formParameters = Object.fromEntries(
          Object.entries(rawParameters).filter(([k, v]) => v !== null && v !== undefined && validColumns.has(k))
        );

        const response = await sessionAwareFetch("/api/process/report-and-process", {
          handlesOwnError: true,
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            processId,
            parameters: formParameters,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          setResult({ success: false, error: errorData.error || "Process execution failed" });
          return;
        }

        const { pInstanceId } = await response.json();

        const pollDeadline = Date.now() + 10 * 60 * 1000;

        const pollStatus = async (): Promise<void> => {
          if (Date.now() > pollDeadline) {
            setResult({ success: false, error: t("process.executionTimeout") });
            return;
          }

          const statusRes = await sessionAwareFetch(`/api/process/report-and-process/${pInstanceId}`, {
            headers: { Authorization: `Bearer ${token}` },
            handlesOwnError: true,
          });

          if (!statusRes.ok) {
            setResult({ success: false, error: "Failed to check process status" });
            return;
          }

          const status = await statusRes.json();

          if (status.isProcessing) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            await pollStatus();
            return;
          }

          const isSuccess = status.result === 1;
          const isWarning = status.result === 2; // Warning code in report-and-process

          if (isSuccess || isWarning) {
            const message = status.errorMsg || (isSuccess ? t("process.completedSuccessfully") : "");

            showProcessToast({
              isSuccess,
              message,
            });

            setShouldTriggerSuccess(true);
            handleSuccessClose(true);
          } else {
            setResult({ success: isSuccess, data: status.errorMsg, error: status.errorMsg });
          }
        };

        await pollStatus();
      } catch (error) {
        logger.error("Report process execution error:", error);
        setResult({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
      }
    });
  }, [
    form,
    processId,
    token,
    parameters,
    setResult,
    setShouldTriggerSuccess,
    handleSuccessClose,
    startTransition,
    t,
    showProcessToast,
  ]);

  return {
    executeJavaProcess,
    handleWindowReferenceExecute,
    handleDirectJavaProcessExecute,
    handleExecute,
    handleReportProcessExecute,
    handleSuccessClose,
    handleNavigateToTab,
    parseProcessResponse,
  };
}
