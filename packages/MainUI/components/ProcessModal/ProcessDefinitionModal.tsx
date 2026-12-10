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
 * @fileoverview ProcessDefinitionModal - Modal component for executing Etendo process definitions
 *
 * This component provides a comprehensive interface for executing different types of processes:
 * - Window Reference Processes: Processes that display a grid for record selection
 * - Direct Java Processes: Processes executed directly via servlet calls
 * - String Function Processes: Processes executed via client-side JavaScript functions
 *
 * The modal handles:
 * - Parameter rendering with various input types
 * - Default value loading via DefaultsProcessActionHandler
 * - Process execution with proper error handling
 * - Response message display and success/error states
 *
 */
import { useRuntimeConfig } from "@/contexts/RuntimeConfigContext";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { type FieldValues, FormProvider, useForm, useFormState, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import CheckIcon from "../../../ComponentLibrary/src/assets/icons/check-circle.svg";
import CloseIcon from "../../../ComponentLibrary/src/assets/icons/x.svg";
import {
  // Contexts
  useTabContext,
  // Hooks
  useProcessConfig,
  useProcessInitialization,
  useProcessInitializationState,
  useSelected,
  useTranslation,
  useProcessCallouts,
  // Next.js
  useRouter,
  useSearchParams,
  // Utilities
  buildPayloadByInputName,
  buildProcessPayload,
  buildProcessScriptContext,
  applyGridSelection,
  updateParametersFromOnLoadResult,
  withFlag,
  withSectionState,
  type ScriptSectionState,
  withLabelOverride,
  withMandatory,
  withRefList,
  normalizeValueMap,
  addDynamicParameter,
  removeParameter,
  evaluateParameterDefaults,
  seedBooleanParameterDefaults,
  seedSessionColumnDefaults,
  isBulkCompletionProcess,
  buildOnLoadScripts,
  isBulkParameterRenderable,
  registerPayScriptDSL,
  compileExpression,
  logger,
  FIELD_REFERENCE_CODES,
  datasource,
  Metadata,
  // Constants
  BUTTON_LIST_REFERENCE_ID,
  BUTTON_REFERENCE_ID,
  PROCESS_TYPES,
  isPickAndExecute,
  PICK_AND_EXECUTE_UI_PATTERN,
  OBUIAPP_REPORT_UI_PATTERN,
  getReportActions,
  type ReportOutputFormat,
  createProcessExpressionContext,
  isParameterDisplayed,
  executeStringFunction,
  // Types
  type ExecuteProcessResult,
  type ProcessDefinitionModalContentProps,
  type RecordValues,
  type ProcessDefinitionModalProps,
  type Tab,
  type ProcessParameter,
  type EntityData,
  type Field,
} from "./imports";
import { resolveProcessModalDescription } from "./resolveProcessModalDescription";
import { findMissingMandatoryParameters } from "./findMissingMandatoryParameters";
import { toClassicBoolean } from "@/utils/toClassicBoolean";
import { useWindowStore } from "@/stores/windowStore";
import { useUserStore } from "@/stores/userStore";
import { useLanguage } from "@/contexts/language";
import { useOptionalDatasourceContext } from "@/contexts/datasourceContext";
import Modal from "../Modal";
import Loading from "../loading";
import { ToastContent } from "../ToastContent";
import WindowReferenceGrid from "./WindowReferenceGrid";
import ProcessDialogHost from "./ProcessDialogHost";
import ParameterDialogHost from "./ParameterDialogHost";
import ModuleComponentHost, { useModuleComponentRequest } from "./moduleComponents/ModuleComponentHost";
import { clearModuleComponents } from "@/utils/processes/definition/moduleComponentStore";
import ProcessMessageBar from "./ProcessMessageBar";
import ProcessParameterSelector from "./selectors/ProcessParameterSelector";
import { useProcessPayload, isDateReference, convertParameterDateFields } from "./hooks/useProcessPayload";
import { useProcessExecution } from "./hooks/useProcessExecution";
import { useProcessFICCallout, type FICCalloutResponse } from "./hooks/useProcessFICCallout";
import { compileOnRefreshFunction, type OnRefreshFunction } from "./processView";
import { useGridRowValidation } from "./hooks/useGridRowValidation";
import { useFormDefaultsSync } from "./hooks/useFormDefaultsSync";
import { ProcessDefaultsReadyContext } from "./ProcessDefaultsReadyContext";
import { withUniqueParameterNames } from "@/utils/processes/definition/uniqueParameterNames";
import { useParameterChangeHooks } from "./hooks/useParameterChangeHooks";
import { useActionDispatchContext } from "./hooks/useActionDispatchContext";
import { compileParameterHook, type CompiledParameterHook } from "@/utils/processes/definition/compileParameterHook";
import { classifyPayscriptBody, evaluateModuleScope } from "@/utils/processes/definition/moduleScope";
import { applyUiExtensions, useUiExtensions } from "@/utils/processes/definition/uiExtensions";
import {
  CLASSIC_HOOK_RUNNER,
  type ClassicHookRunner,
  createClassicHookRunner,
  namedHookScope,
  resolveProcessHookBodies,
  selectParameterHookBody,
} from "@/utils/processes/definition/classicFunctionNames";
import { isManualProcess } from "@/utils/processes/definition/pickAndExecute";
import {
  clearScriptScope,
  createFormHandle,
  createViewProxy,
  findParameter,
  resolveFormKey,
  type FieldController,
  type GridController,
  type GridResolver,
  type OpenProcessParams,
  type ViewController,
  type LaunchingTab,
  type ViewData,
} from "@/utils/processes/definition/scriptProxies";
import {
  makeFooterButtonHandle,
  withCancelHidden,
  withCloseHidden,
  withOkForceEnabled,
  shouldClearSeedValidationErrors,
  EMPTY_SCRIPT_BUTTON_STATE,
  type ScriptButtonState,
} from "@/utils/processes/definition/utils";
import { shouldRunProcessLifecycleHooks } from "@/utils/processes/definition/processLifecycle";
import {
  getMessageBarState,
  isolateMessageBar,
  messageBar,
  subscribeMessageBar,
  type MessageBarState,
} from "@/utils/processes/definition/messageBarStore";
import {
  getProcessStack,
  isTopmostProcessModal,
  pushProcess,
  subscribeProcessStack,
} from "@/utils/processes/definition/processStack";
import { buildNestedLaunch } from "@/utils/processes/definition/nestedLaunch";
import {
  findOversizedFile,
  getProcessFileUploadMaxSize,
  PROCESS_FILE_MAX_SIZE_EXCEEDED_MESSAGE,
} from "@/utils/process/fileUploadMaxSize";
import { createI18N } from "@/utils/ob/i18n";
import type { OBShim } from "@/utils/ob/types";
import { type GridDictionaryHooks, resolveGridDictionaryHooks } from "@/utils/processes/definition/gridDictionaryHooks";
import { bindsManualHandler } from "@/utils/processes/definition/manualHandler";
import {
  isDirectExecuteResult,
  shouldFireDirectExecute,
  shouldRenderDirectExecuteOverlay,
} from "@/utils/processes/definition/directExecute";
import { initialProcessParameters } from "@/utils/processes/definition/manualProcess";
import { buildSourceView, rootSelectedRecord } from "@/utils/processes/definition/sourceView";
import { useAncestorTabSnapshots } from "@/hooks/useAncestorTabSnapshots";
import { useCurrentWindowIdentifier } from "@/contexts/CurrentWindowContext";
import { useLiveTabValuesStore } from "@/stores/liveTabValuesStore";
import { windowMessageBar } from "@/utils/processes/definition/manualHandler";
import { getOptionsFetcher } from "@/utils/processes/definition/selectorFetchers";
import { useTabRefreshContext } from "@/contexts/TabRefreshContext";
import { REFRESH_TYPES } from "@/utils/toolbar/constants";
import { buildDefaultsRequestPayload } from "./utils/defaultsRequestPayload";
import {
  DEFAULT_PROCESS_PARAM_GROUP_ID,
  groupProcessParametersByFieldGroup,
  hasVisibleParameter,
  type ProcessParameterGroup,
} from "./utils/groupProcessParametersByFieldGroup";
import { buildSuccessBannerMessage, readBannerTitle } from "./utils/responseBanner";
import { isMandatoryParameterMissing } from "./utils/isMandatoryParameterMissing";
import { CollapsibleSection } from "./components/CollapsibleSection";
import { ProcessModalFooter } from "./components/ProcessModalFooter";

// ---------------------------------------------------------------------------
// Exported types (consumed by hooks and external components)
// ---------------------------------------------------------------------------

export type GridSelectionStructure = {
  [entityName: string]: {
    _selection: EntityData[];
    _allRows: EntityData[];
  };
};

export type GridSelectionUpdater = GridSelectionStructure | ((prev: GridSelectionStructure) => GridSelectionStructure);

type AutoSelectLogic = {
  field?: string;
  operator?: string; // '=', '!=', '>', '<', 'in'
  value?: string | number | boolean | string[] | number[] | symbol | null;
  valueFromContext?: string;
  ids?: string[]; // alternative to logic by field
};

type AutoSelectConfig = {
  table?: string; // key used in gridSelection (dBColumnName or entityName)
  logic?: AutoSelectLogic;
  _gridSelection?: Record<string, string[]>; // backward-compatible payload
};

// ---------------------------------------------------------------------------
// Module-level constants / helpers
// ---------------------------------------------------------------------------

/** Fallback object for record values when no record context exists */
export const FALLBACK_RESULT = {};

/** Reference ID for window reference field types */
const WINDOW_REFERENCE_ID = FIELD_REFERENCE_CODES.WINDOW.id;

/** Stable empty reference used when a process has no shared module scope. */
const EMPTY_MODULE_SCOPE: Record<string, unknown> = {};

// ---------------------------------------------------------------------------
// evaluateWindowReferenceDisplay — display-logic evaluation for grid params
// ---------------------------------------------------------------------------

interface EvaluateWindowReferenceDisplayOptions {
  parameter: ProcessParameter;
  logicFields?: Record<string, boolean>;
  formValues: Record<string, unknown>;
  availableFormData: Record<string, unknown>;
  parameters: Record<string, ProcessParameter>;
  session: Record<string, unknown>;
  recordValues: Record<string, unknown>;
  parentFields?: Record<string, Field>;
  /** AD window id, so display logic resolves window-scoped preferences. */
  windowId?: string;
}

const evaluateWindowReferenceDisplay = (options: EvaluateWindowReferenceDisplayOptions): boolean => {
  const {
    parameter,
    logicFields,
    formValues,
    availableFormData,
    parameters,
    session,
    recordValues,
    parentFields,
    windowId,
  } = options;
  let isDisplayed = true;
  const defaultsDisplayLogic = logicFields?.[`${parameter.name}.display`];

  if (parameter.displayLogic) {
    const mergedValues = { ...availableFormData, ...formValues };
    const hasData = Object.keys(mergedValues).length > 0;
    const isMalformedLogic = parameter.displayLogic.includes("_logic") && !parameter.displayLogic.includes("@");

    if (!isMalformedLogic && hasData) {
      try {
        const compiledExpr = compileExpression(parameter.displayLogic);

        const smartContext = createProcessExpressionContext({
          values: mergedValues,
          parameters,
          recordValues,
          parentFields,
          session,
          windowId,
        });

        isDisplayed = toClassicBoolean(compiledExpr(smartContext, smartContext, windowId));
      } catch (error) {
        logger.warn(`Error evaluating display logic for ${parameter.name}`, error);
      }
    }
  } else if (defaultsDisplayLogic !== undefined) {
    isDisplayed = defaultsDisplayLogic;
  }
  return isDisplayed;
};

/**
 * Best-effort keyboard focus for a migrated `form.focusInItem(name)` call. The
 * modal's selectors render a real input with a `name` attribute, so a DOM lookup
 * is the reliable path; react-hook-form's `setFocus` is the fallback for inputs
 * that forward a ref.
 */
function focusFormField(form: UseFormReturn, name: string): void {
  if (typeof document !== "undefined") {
    const element = document.querySelector(`[name="${name}"]`);
    if (element instanceof HTMLElement) {
      element.focus();
      return;
    }
  }
  try {
    form.setFocus(name as never);
  } catch {
    // Best-effort: nothing focusable matched the requested item.
  }
}

/** Returns the grid-selection structure with every loaded row selected. */
function selectAllGridRows(prev: GridSelectionStructure): GridSelectionStructure {
  const next: GridSelectionStructure = {};
  for (const [gridName, grid] of Object.entries(prev)) {
    next[gridName] = { ...grid, _selection: [...grid._allRows] };
  }
  return next;
}

// ---------------------------------------------------------------------------
// ProcessDefinitionModalContent
// ---------------------------------------------------------------------------

/**
 * ProcessDefinitionModalContent - Core modal component for process execution
 *
 * Handles three types of process execution:
 * 1. Window Reference Processes - Displays a grid for record selection
 * 2. Direct Java Processes - Executes servlet directly using javaClassName
 * 3. String Function Processes - Executes client-side JavaScript functions
 */

/** The tab of a window-reference (grid) parameter, or null for any other parameter. */
function windowReferenceTabOf(parameter: ProcessParameter): Tab | null {
  if (parameter.reference !== WINDOW_REFERENCE_ID || !parameter.window?.tabs) return null;
  return parameter.window.tabs[0] as Tab;
}

function ProcessDefinitionModalContent({
  onClose,
  button,
  open,
  onSuccess,
  type,
  keepOpenOnSuccess,
  contextRecord,
  windowId: windowIdProp,
  callerField: callerFieldProp,
  ownerTab,
  externalParams,
  callerContext,
  stackEntryId,
}: ProcessDefinitionModalContentProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const { getLabel, language } = useLanguage();
  const { graph } = useSelected();
  const { tab: contextTab, record: tabRecord, auxiliaryInputs: tabAuxiliaryInputs } = useTabContext();
  // A nested launch renders outside any tab: it runs in its owner's tab (Classic buttonOwnerView).
  const tab = contextTab ?? ownerTab;
  const refetchDatasource = useOptionalDatasourceContext()?.refetchDatasource;
  const record = tabRecord ?? (contextRecord as typeof tabRecord);
  const session = useUserStore((s) => s.session);
  const user = useUserStore((s) => s.user);
  const token = useUserStore((s) => s.token);
  const getCsrfToken = useUserStore((s) => s.getCsrfToken);
  const router = useRouter();
  const searchParams = useSearchParams();
  const triggerRecovery = useWindowStore((s) => s.triggerRecovery);
  const isRecoveryLoading = useWindowStore((s) => s.isRecoveryLoading);

  const { config: runtimeConfig } = useRuntimeConfig();
  const [processDefinition, setProcessDefinition] = useState(button.processDefinition);
  const processId = processDefinition.id;

  // Build the reusable process script context (auth-aware HTTP helpers)
  // Memoized so the reference is stable: the useEffect that depends on it won't re-run on every render.
  // `open` and `processId` give every opening of the dialog its own OB object, so the module extension scripts
  // (and the state hooks keep on OB) never leak from one opening or process to the next.
  // biome-ignore lint/correctness/useExhaustiveDependencies: open and processId only renew the context per opening
  const processScriptContext = useMemo(
    () =>
      buildProcessScriptContext({
        token: token || "",
        getCsrfToken,
        getLabel,
        language,
        user,
        windowId: tab?.window,
        classicHost: runtimeConfig?.etendoClassicHost,
      }),
    [token, getCsrfToken, getLabel, language, user, tab?.window, runtimeConfig?.etendoClassicHost, open, processId]
  );

  // Shared module scope: when em_etmeta_payscript_logic holds a JS module body
  // (declarations, not a PayScript DSL expression), evaluate it once per open so
  // its helpers/constants/state are visible to every hook. The body runs with the
  // shared OB shim in context, so its OB.<NS>.* registrations persist too. DSL
  // bodies (the existing case) keep their registry path untouched.
  const { moduleScope, isPayscriptDsl } = useMemo(() => {
    const body = processDefinition.etmetaPayscriptLogic;
    if (!open || !body || !body.trim()) {
      return { moduleScope: EMPTY_MODULE_SCOPE, isPayscriptDsl: false };
    }
    if (classifyPayscriptBody(body) === "dsl") {
      return { moduleScope: EMPTY_MODULE_SCOPE, isPayscriptDsl: true };
    }
    return {
      moduleScope: evaluateModuleScope(body, { Metadata, ...processScriptContext }),
      isPayscriptDsl: false,
    };
  }, [open, processDefinition.etmetaPayscriptLogic, processScriptContext]);

  // Module extension scripts (web/<javaPackage>/newui/ of each module) register their functions on this
  // opening's OB, under the names the dictionary references. A manual process keeps its current path unless its
  // Classic handler is bound (see manualHandler.ts). The files run after
  // the module scope (they never re-evaluate it nor reset its state) and synchronously, so the hooks below bind to
  // them in the same render the scripts arrive.
  const bindsModuleScripts = !isManualProcess(processDefinition) || bindsManualHandler(processDefinition);
  const uiExtensions = useUiExtensions(open && bindsModuleScripts);
  const classicHookRunner = useMemo(() => {
    if (!uiExtensions.ready) {
      return undefined;
    }
    applyUiExtensions(uiExtensions.modules, { Metadata, ...processScriptContext });
    return createClassicHookRunner({ ob: processScriptContext.OB, messageBar: processScriptContext.messageBar });
  }, [uiExtensions, processScriptContext]);

  // Single script context shared by every migrated hook (onLoad / onProcess /
  // onRefresh / onParameterChange / onGridLoad). Module-scope helpers are spread
  // last so they resolve by bare name; reserved context names (OB, callAction,
  // messageBar, …) must not be redeclared as helpers. The runner of the hooks bound
  // to module scripts goes after them, so a helper can never shadow it.
  const scriptHookContext = useMemo(
    () => ({
      Metadata,
      ...processScriptContext,
      ...moduleScope,
      ...(classicHookRunner ? { [CLASSIC_HOOK_RUNNER]: classicHookRunner } : {}),
    }),
    [processScriptContext, moduleScope, classicHookRunner]
  );

  // Process hook bodies: the EM_ETMETA_* field when it has code, otherwise the function a module script
  // registered under the Classic name (or the process identifier). Every hook path below consumes these.
  const { etmetaOnprocess, etmetaOnload, etmetaOnRefresh } = useMemo(
    () => resolveProcessHookBodies(processDefinition, namedHookScope(scriptHookContext)),
    [processDefinition, scriptHookContext]
  );

  // Compile etmetaOnRefresh once into a callable so we can attach it to the
  // "view" argument passed into onLoad/onProcess (mirrors classic's
  // view.onRefreshFunction; see processView.ts). undefined when the column is null.
  const onRefreshFunction: OnRefreshFunction | undefined = useMemo(
    () => compileOnRefreshFunction(etmetaOnRefresh, scriptHookContext),
    [etmetaOnRefresh, scriptHookContext]
  );
  const javaClassName = processDefinition.javaClassName;

  const [gridRefreshKey, setGridRefreshKey] = useState(0);

  const [parameters, setParameters] = useState(initialProcessParameters(button.processDefinition));
  const [result, setResult] = useState<ExecuteProcessResult | null>(null);
  const isFinalSuccess = result?.success === true && !result?.keepOpen;
  const [isPending, startTransition] = useTransition();
  const [loading, setLoading] = useState(true);
  const [loadingMetadata, setLoadingMetadata] = useState(false);

  // Direct-execute mode: onLoad returned { type: "directExecute" }, so the modal
  // skips its chrome and auto-fires onProcess once. See ./utils/../directExecute.
  const [directExecuteRequested, setDirectExecuteRequested] = useState(false);
  const directExecuteFiredRef = useRef(false);
  // The bare direct-execute overlay does not host ProcessMessageBar, so the modal
  // has to know when a message exists to give the chrome (and the bar) back.
  const processStack = useSyncExternalStore(subscribeProcessStack, getProcessStack, getProcessStack);
  const isTopmostModal = isTopmostProcessModal(processStack, stackEntryId);

  // A component a module script opened (openComponent) replaces the dialog content while it is open, where the New UI
  // rendered its own process components. Closing the topmost dialog closes a component left open.
  const moduleComponentRequest = useModuleComponentRequest();
  useEffect(() => {
    if (!open && isTopmostModal) clearModuleComponents();
  }, [open, isTopmostModal]);
  const hasMessageBarMessage = useSyncExternalStore(
    subscribeMessageBar,
    () => getMessageBarState() !== null,
    () => false
  );

  const [gridSelection, setGridSelectionInternal] = useState<GridSelectionStructure>({});
  const [shouldTriggerSuccess, setShouldTriggerSuccess] = useState(false);
  const [fileParams, setFileParams] = useState<Record<string, File>>({});
  // The file size error this modal showed, so that the next execute click hides that message and no other.
  const fileSizeMessageRef = useRef<MessageBarState | null>(null);

  const handleFileChange = useCallback((paramName: string, file: File | null) => {
    setFileParams((prev) => {
      if (file) return { ...prev, [paramName]: file };
      const next = { ...prev };
      delete next[paramName];
      return next;
    });
  }, []);

  // Ref (not state) to store _filterExpressions returned by JS onLoad scripts.
  // Using a ref avoids triggering re-renders that would cause infinite loops.
  const onLoadFilterExpressionsRef = useRef<Record<string, Record<string, string>>>({});

  // Identity of the open session for which onLoad already ran. onLoad must run
  // once per open (classic semantics: the popup's onLoad fires once), keyed on
  // stable record ids — NOT object references — so a parent-grid refetch
  // triggered by a script (e.g. refreshGrid) cannot re-fire onLoad in a loop.
  const onLoadIdentityRef = useRef<string | null>(null);

  const setGridSelection = useCallback((updater: GridSelectionUpdater) => {
    setGridSelectionInternal((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return next;
    });
  }, []);

  const [autoSelectConfig, setAutoSelectConfig] = useState<AutoSelectConfig | null>(null);
  const [autoSelectApplied, setAutoSelectApplied] = useState(false);
  const [availableButtons, setAvailableButtons] = useState<Array<{ value: string; label: string; isFilter?: boolean }>>(
    []
  );
  const [rulesRegistered, setRulesRegistered] = useState(false);

  // Register PayScript DSL if the em_etmeta_payscript_logic column holds a DSL
  // expression. JS module bodies take the shared-scope path instead (see the
  // moduleScope memo above) and must not be registered as DSL.
  useEffect(() => {
    if (processDefinition.id && isPayscriptDsl && processDefinition.etmetaPayscriptLogic) {
      registerPayScriptDSL(processDefinition.id, processDefinition.etmetaPayscriptLogic);
      setRulesRegistered(true);
    }
  }, [processDefinition, isPayscriptDsl]);

  useEffect(() => {
    let active = true;

    const fetchDynamicButtons = async (referenceId: string) => {
      try {
        const result = (await datasource.get("ADList", {
          criteria: [{ fieldName: "reference.id", operator: "equals", value: referenceId }],
          sortBy: "sequenceNumber",
          _startRow: 0,
          _endRow: 100,
        })) as any;

        return result?.response?.data || result?.data?.response?.data || [];
      } catch (e) {
        logger.error("Failed to fetch dynamic buttons", e);
        return [];
      }
    };

    const getListButtons = (refList: any[]): any[] => {
      return refList.map((item) => ({
        value: item.value,
        label: item.label,
      }));
    };

    const getDynamicButtons = async (buttonListParam: any) => {
      const rawRefKey = buttonListParam.referenceSearchKey;
      const referenceId = rawRefKey && typeof rawRefKey === "object" ? (rawRefKey as { id: string }).id : rawRefKey;

      if (!referenceId) return [];

      const responseData = await fetchDynamicButtons(referenceId);
      if (!responseData || responseData.length === 0) return [];

      return responseData.map((item: any) => ({
        value: item.searchKey,
        label: item.name,
        isFilter: ["filter", "search", "refresh"].includes(item.searchKey?.toLowerCase()),
      }));
    };

    const loadButtons = async () => {
      const allParameters = Object.values(parameters);
      const buttonListParam = allParameters.find((p) => p.reference === BUTTON_LIST_REFERENCE_ID);
      const individualButtons = allParameters.filter((p) => p.reference === BUTTON_REFERENCE_ID);

      if (!buttonListParam && individualButtons.length === 0) {
        if (active) setAvailableButtons([]);
        return;
      }

      const buttons: Array<{ value: string; label: string; isFilter?: boolean }> = [];

      if (buttonListParam) {
        if (buttonListParam.refList && buttonListParam.refList.length > 0) {
          buttons.push(...getListButtons(buttonListParam.refList));
        } else {
          const dynamicButtons = await getDynamicButtons(buttonListParam);
          buttons.push(...dynamicButtons);
        }
      }

      const individualMapped = individualButtons.map((p) => ({
        value: p.dBColumnName ?? "",
        label: p.name,
      }));
      buttons.push(...individualMapped);

      if (active) {
        setAvailableButtons(buttons);
      }
    };

    loadButtons();
    return () => {
      active = false;
    };
  }, [parameters]);

  // Handle case when modal is opened from sidebar (no tab context)
  const selectedRecords = useMemo(() => (tab && graph ? graph.getSelectedMultiple(tab) : []), [graph, tab]);
  const selectedRecordsCount = (selectedRecords || []).length;

  const firstWindowReferenceParam = useMemo(
    () => Object.values(parameters).find((param) => param.reference === WINDOW_REFERENCE_ID),
    [parameters]
  );

  const windowReferenceTab = firstWindowReferenceParam?.window?.tabs?.[0] as Tab;
  const tabId = windowReferenceTab?.id || "";
  const windowId = tab?.window || windowIdProp || "";

  const recordValues: RecordValues | null = useMemo(() => {
    if (!record || !tab?.fields) return FALLBACK_RESULT;
    return buildPayloadByInputName(record, tab.fields);
  }, [record, tab?.fields]);

  // Pick-and-Execute discriminator: prefers the explicit `uiPattern` from metadata
  // and falls back to the presence of a Window Reference parameter for legacy seeds.
  // From the loaded definition: a nested launch starts from a stub button without parameters.
  const isPE = useMemo(() => isPickAndExecute(processDefinition), [processDefinition]);

  const {
    fetchConfig,
    loading: processConfigLoading,
    error: processConfigError,
    config: processConfig,
  } = useProcessConfig({
    processId: processId || "",
    windowId: windowId || "",
    tabId,
    javaClassName,
  });

  const {
    processInitialization,
    loading: initializationLoading,
    error: initializationError,
  } = useProcessInitialization({
    processId: processId || "",
    windowId: windowId || "",
    recordId: record?.id ? String(record.id) : undefined,
    enabled: !!processId && open,
    record: record || undefined,
    tab: tab || undefined,
    type,
    externalParams,
    callerContext,
  });

  const memoizedParameters = useMemo(() => Object.values(parameters), [parameters]);

  const {
    initialState,
    logicFields: staticLogicFields,
    filterExpressions,
    hasData: hasInitialData,
  } = useProcessInitializationState(processInitialization, memoizedParameters);

  // Dynamic logic fields updated by server-side FIC callout responses.
  // These take precedence over the static initialization values.
  const [calloutLogicFields, setCalloutLogicFields] = useState<Record<string, boolean>>({});

  // Display / readonly flags toggled imperatively by migrated scripts (item.show /
  // hide / setDisabled). Merged last so a script's explicit choice wins.
  const [scriptLogicFields, setScriptLogicFields] = useState<Record<string, boolean>>({});
  // Sections (field groups) a script showed, hid, expanded or collapsed (Classic `form.getItem('<group>')`).
  const [scriptSections, setScriptSections] = useState<Record<string, ScriptSectionState>>({});
  const scriptSectionsRef = useRef(scriptSections);
  scriptSectionsRef.current = scriptSections;

  // Field labels retitled imperatively by migrated scripts (item.setTitle, Classic
  // `item.title = …`). Keyed by parameter name; empty means the static label is used.
  const [scriptLabelOverrides, setScriptLabelOverrides] = useState<Record<string, string>>({});

  // Footer-button visibility/enablement toggled imperatively by migrated scripts
  // (view.popupButtons / view.cancelButton / the close X). Reset on each open.
  const [scriptButtonState, setScriptButtonState] = useState<ScriptButtonState>(EMPTY_SCRIPT_BUTTON_STATE);

  // Pending view.fireOnPause callbacks, keyed by id so a later call for the same
  // id replaces the earlier pending one. Cleared when the modal closes.
  const onPauseTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Live execute-button enabled state, so the async onLoad callback's
  // `view.okButton.isEnabled()` reads the current value (not a render-time stale).
  // Updated each render once `isActionButtonDisabled` is computed (below).
  const okEnabledRef = useRef(false);

  // Combined view: static defaults < dynamic callout updates < script overrides.
  const logicFields = useMemo(
    () => ({ ...staticLogicFields, ...calloutLogicFields, ...scriptLogicFields }),
    [staticLogicFields, calloutLogicFields, scriptLogicFields]
  );

  // Reset callout + script logic fields when the modal closes
  useEffect(() => {
    if (!open) {
      setCalloutLogicFields({});
      setScriptLogicFields({});
      setScriptLabelOverrides({});
      setScriptSections({});
    }
  }, [open]);

  const isBulkCompletion = useMemo(
    () => isBulkCompletionProcess(processDefinition, parameters),
    [processDefinition, parameters]
  );

  const onLoadScripts = useMemo(
    () => buildOnLoadScripts(etmetaOnload, isBulkCompletion),
    [etmetaOnload, isBulkCompletion]
  );

  // Stable processConfig object for WindowReferenceGrid — prevents new reference on every render.
  const stableProcessConfig = useMemo(
    () => ({
      processId: processConfig?.processId || "",
      ...processConfig,
      _filterExpressions: onLoadFilterExpressionsRef.current,
      defaults: (processInitialization?.defaults || {}) as Record<string, { value: string; identifier: string }>,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      JSON.stringify(processConfig),
      JSON.stringify(processInitialization?.defaults),
      JSON.stringify(onLoadFilterExpressionsRef.current),
    ]
  );

  // Combined form data: record values + process defaults
  const availableFormData = useMemo(() => {
    if (!record || !tab) {
      const combined = {
        ...initialState,
        _processId: processId,
      };
      const evaluatedDefaults = evaluateParameterDefaults(parameters, session || {}, combined, windowId);
      Object.assign(combined, evaluatedDefaults);
      seedBooleanParameterDefaults(combined, parameters);
      seedSessionColumnDefaults(combined, parameters, session || {});

      const parametersList = Object.values(parameters);
      for (const param of parametersList) {
        const isDateField = param.reference && isDateReference(param.reference);
        if (isDateField) {
          convertParameterDateFields(combined, param);
        }
      }
      return combined;
    }

    const basePayload = buildProcessPayload(record, tab, {}, {});
    // Flatten raw defaults so expressions like @adcs_action@ resolve to a simple
    // string instead of a { value, identifier } object. Without this, any
    // defaultValue expression that references an unmapped raw column key (keys
    // without the "inp" prefix that mapInitializationResponse leaves as-is) would
    // receive the raw object, causing evaluateParameterDefaults to compute wrong
    // values and corrupting the form state submitted to the backend.
    const flatDefaults = Object.fromEntries(
      Object.entries(processInitialization?.defaults || {}).map(([key, val]) => [
        key,
        val && typeof val === "object" && "value" in val ? (val as { value: unknown }).value : val,
      ])
    );
    const combined = {
      ...basePayload,
      // Include raw parameter keys from DefaultsProcessActionHandler (e.g. "currentStatus")
      // alongside the display-name-mapped versions (e.g. "Current Status").
      // Selector filters on the backend use @currentStatus@ (the raw key), not the display name.
      ...flatDefaults,
      ...initialState,
      _processId: processId,
    };

    const evaluatedDefaults = evaluateParameterDefaults(parameters, session || {}, combined, windowId);
    Object.assign(combined, evaluatedDefaults);
    seedBooleanParameterDefaults(combined, parameters);
    seedSessionColumnDefaults(combined, parameters, session || {});

    const parametersList = Object.values(parameters);
    for (const param of parametersList) {
      const isDateField = param.reference && isDateReference(param.reference);
      if (isDateField) {
        convertParameterDateFields(combined, param);
      }
    }
    return combined;
  }, [record, tab, initialState, parameters, session, processId]);

  const form = useForm({
    defaultValues: availableFormData as any,
    mode: "onChange",
  });

  // Re-applies process defaults when availableFormData changes (async defaults,
  // session, parameters) while preserving values set by onLoad/onChange scripts
  // (e.g. view.theForm.getItem(...).setValue(...)) so a later reset cannot wipe them.
  useFormDefaultsSync(form, availableFormData as FieldValues);

  // Clear validation errors raised during the initial default/FIC seeding, once per
  // open, after seeding settles — Classic shows no mandatory error on open. Normal
  // onChange/submit validation is unaffected afterwards.
  const seedErrorsClearedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      seedErrorsClearedRef.current = false;
      return;
    }
    if (!shouldClearSeedValidationErrors(open, loading, initializationLoading, seedErrorsClearedRef.current)) {
      return;
    }
    seedErrorsClearedRef.current = true;
    form.clearErrors();
  }, [open, loading, initializationLoading, form]);

  // Initialize gridSelection from filterExpressions
  useEffect(() => {
    if (open && filterExpressions && Object.keys(filterExpressions).length > 0) {
      const initialGrids: GridSelectionStructure = {};
      for (const gridName of Object.keys(filterExpressions)) {
        initialGrids[gridName] = { _selection: [], _allRows: [] };
      }
      setGridSelection(initialGrids);
    } else if (!open) {
      setGridSelection({});
    }
  }, [open, filterExpressions, setGridSelection]);

  const { isSubmitting } = useFormState({ control: form.control });
  const rawFormValues = form.watch();
  // Stabilize reference: only change identity when values actually change (deep equality).
  // Prevents WindowReferenceGrid and display-logic from re-running on every unrelated render.
  const formValuesRef = useRef(rawFormValues);
  if (JSON.stringify(formValuesRef.current) !== JSON.stringify(rawFormValues)) {
    formValuesRef.current = rawFormValues;
  }
  const formValues = formValuesRef.current;

  // Parameter-level migrated JS hooks. `onParameterChange` is bound centrally to
  // value changes; `onGridLoad` is compiled per grid parameter and handed to its
  // WindowReferenceGrid. Both share `scriptHookContext` (built above) with the
  // process-level hooks, so module-scope helpers resolve here too.
  const scriptFormHandle = useMemo(() => createFormHandle(form), [form]);

  // Live `parameters` snapshot for the controller's synchronous reads (getValueMap),
  // avoiding a stale closure without rebuilding the controller on every change.
  const parametersRef = useRef(parameters);
  useEffect(() => {
    parametersRef.current = parameters;
  }, [parameters]);

  // Resolves a parameter's current visibility from the same inputs the rendered
  // selector uses, so the script-facing `item.isVisible()` agrees with what the
  // user sees. Recomputed every render into a ref so the (identity-stable)
  // controller below reads fresh state without rebuilding (which would
  // re-subscribe the onChange hook).
  const isParamDisplayedRef = useRef<(name: string) => boolean>(() => true);
  isParamDisplayedRef.current = (name: string) => {
    const parameter = findParameter(name, parameters);
    if (!parameter) return true;
    const evaluationContext = createProcessExpressionContext({
      values: formValues,
      parameters,
      recordValues: recordValues || {},
      parentFields: tab?.fields,
      session,
      windowId,
    });
    return isParameterDisplayed({ parameter, logicFields, values: formValues, evaluationContext, windowId });
  };

  // Imperative bridge backing the form-item API (item.setRequired / setDisabled /
  // show / hide / setValueMap / form.addField / ...). Built from stable setters,
  // refs and the form instance, so its identity is stable and the onChange
  // subscription below never re-subscribes.
  const fieldController = useMemo<FieldController>(
    () => ({
      setRequired: (name, required) => setParameters((prev) => withMandatory(prev, name, required)),
      setDisabled: (name, disabled) => setScriptLogicFields((prev) => withFlag(prev, `${name}.readonly`, disabled)),
      setDisplayed: (name, displayed) => setScriptLogicFields((prev) => withFlag(prev, `${name}.display`, displayed)),
      isDisplayed: (name) => isParamDisplayedRef.current(name),
      setTitle: (name, title) => setScriptLabelOverrides((prev) => withLabelOverride(prev, name, title)),
      setValueMap: (name, map) => setParameters((prev) => withRefList(prev, name, normalizeValueMap(map))),
      getValueMap: (name) => findParameter(name, parametersRef.current)?.refList ?? [],
      addField: (field) => setParameters((prev) => addDynamicParameter(prev, field)),
      removeField: (target) => setParameters((prev) => removeParameter(prev, target)),
      focusField: (name) => focusFormField(form, name),
      setSectionDisplayed: (groupId, displayed) =>
        setScriptSections((prev) => withSectionState(prev, groupId, { displayed })),
      setSectionExpanded: (groupId, expanded) =>
        setScriptSections((prev) => withSectionState(prev, groupId, { expanded })),
      isSectionDisplayed: (groupId) => scriptSectionsRef.current[groupId]?.displayed ?? true,
      fetchOptions: (name) => getOptionsFetcher(form.control, name)?.(),
    }),
    [form]
  );

  // The launching tab's reloads, as after a process: its grid and form, and the tabs above it.
  const { triggerRefresh, triggerParentRefreshes } = useTabRefreshContext();
  const refreshLaunchingTab = useCallback(() => {
    if (!tab?.id) return;
    refetchDatasource?.(tab.id);
    void triggerRefresh(tab.tabLevel, REFRESH_TYPES.FORM);
  }, [refetchDatasource, triggerRefresh, tab?.id, tab?.tabLevel]);
  const refreshLaunchingParents = useCallback(() => {
    if (tab) void triggerParentRefreshes(tab.tabLevel);
  }, [triggerParentRefreshes, tab]);
  const refreshLaunchingTabAndParents = useCallback(() => {
    refreshLaunchingTab();
    refreshLaunchingParents();
  }, [refreshLaunchingTab, refreshLaunchingParents]);
  // The auxiliary inputs the launching tab computed for its record (Classic `auxInputs` of the view form): they are
  // part of the tab's `getContextInfo()`. The tab context holds those of the record its form initialized; the
  // selection context, those computed for the selected row of a grid.
  const windowIdentifier = useCurrentWindowIdentifier();
  const launchingSelection = useLiveTabValuesStore((state) =>
    tab?.id ? state.selectionEntries[windowIdentifier]?.[tab.id] : undefined
  );
  const launchingRecordId = (record as { id?: unknown } | null)?.id;
  const launchingAuxiliaryInputs = useMemo(
    () => ({
      ...(launchingSelection?.recordId === launchingRecordId ? launchingSelection?.values : undefined),
      ...(contextTab?.id === tab?.id ? tabAuxiliaryInputs : undefined),
    }),
    [launchingSelection, launchingRecordId, contextTab?.id, tab?.id, tabAuxiliaryInputs]
  );
  // The tabs above the launching one (Classic `parentView` chain): their context is part of the tab's context.
  const launchingChain = useAncestorTabSnapshots(tab);
  const launchingAncestors = useMemo(() => launchingChain.slice(1), [launchingChain]);
  const launchingTab = useMemo<LaunchingTab | undefined>(() => {
    const sourceView = buildSourceView(
      tab,
      record as Record<string, unknown> | null,
      launchingAuxiliaryInputs,
      launchingAncestors
    );
    if (!sourceView) return undefined;
    return {
      sourceView,
      getSelectedRecords: () => selectedRecords as EntityData[],
      getRootRecord: () => rootSelectedRecord(launchingChain),
      refresh: refreshLaunchingTab,
      refreshParents: refreshLaunchingParents,
      showMessage: (type, title, text) => {
        windowMessageBar(processScriptContext.OB).setMessage(type, title, text);
      },
    };
  }, [
    tab,
    record,
    launchingAuxiliaryInputs,
    launchingAncestors,
    launchingChain,
    selectedRecords,
    refreshLaunchingTab,
    refreshLaunchingParents,
    processScriptContext,
  ]);

  // The dialog's close for the script `view` (`closeClick()`); set once `performClose` is declared below.
  const performCloseRef = useRef<() => void>(() => undefined);

  // Read-only environment data surfaced on the `view` (pure values; no controller
  // needed). The same object reaches every hook via the canonical view builder.
  // Properties the scripts assign on their `view`, shared by every view of this modal (Classic's
  // single view object). A stable object, emptied on each open.
  const scriptViewScopeRef = useRef<Record<string, unknown>>({});
  const viewData = useMemo<ViewData>(
    () => ({
      scriptScope: scriptViewScopeRef.current,
      windowId,
      // A nested launch forwards its launcher field (carrying the launcher's view, so the nested
      // script reaches `view.callerField.view`); a top-level open derives it from the button.
      callerField: callerFieldProp ?? {
        id: button.processDefinition.fieldId as string | undefined,
        name: (button.processDefinition.fieldName ?? button.name) as string | undefined,
        columnId: button.processDefinition.columnId as string | undefined,
        record: record ?? undefined,
      },
      parentWindow: tab ?? undefined,
      sourceView: launchingTab?.sourceView,
      launchingTab,
      parentRecord: recordValues ?? (record as Record<string, unknown>) ?? undefined,
      activeTabId: tab?.id,
      processDefinition: button.processDefinition,
    }),
    [windowId, button, record, recordValues, tab, callerFieldProp, launchingTab]
  );

  // Lifecycle actions + footer chrome behind the `view`. Mirrors fieldController:
  // each method delegates to a real modal handle, so the proxies stay pure.
  const viewController = useMemo<ViewController>(
    () => ({
      refresh: () => {
        if (tab?.id) refetchDatasource?.(tab.id);
        setGridRefreshKey((prev) => prev + 1);
      },
      fireOnPause: (id, fn, delay) => {
        const timers = onPauseTimersRef.current;
        const pending = timers.get(id);
        if (pending) clearTimeout(pending);
        timers.set(
          id,
          setTimeout(() => {
            timers.delete(id);
            fn();
          }, delay)
        );
      },
      // Force a recompute of the reactive stores the form/footer already read.
      handleReadOnlyLogic: () => setScriptLogicFields((prev) => ({ ...prev })),
      handleButtonsStatus: () => setScriptButtonState((prev) => ({ ...prev })),
      getSelection: () => selectedRecords as EntityData[],
      selectAllRecords: () => setGridSelection((prev) => selectAllGridRows(prev)),
      getFooterButtons: () => availableButtons.map((btn) => makeFooterButtonHandle(btn, setScriptButtonState)),
      setCancelHidden: (hidden) => setScriptButtonState((prev) => withCancelHidden(prev, hidden)),
      setCloseHidden: (hidden) => setScriptButtonState((prev) => withCloseHidden(prev, hidden)),
      isOkButtonEnabled: () => okEnabledRef.current,
      enableOkButton: () => setScriptButtonState((prev) => withOkForceEnabled(prev, true)),
      // Layer a nested process modal on top, running in this modal's tab and record; after a
      // successful execution the host refreshes the caller view, mirroring classic behaviour.
      openProcess: (params) =>
        pushProcess(
          buildNestedLaunch(params, {
            windowId,
            viewData,
            ownerTab: tab,
            ownerRecord: record ?? undefined,
            ownerGraph: graph,
            onRefreshFunction,
          })
        ),
      // Classic `closeClick()`: the dialog's own close (declared below, read through a ref).
      close: () => performCloseRef.current(),
    }),
    [
      tab?.id,
      refetchDatasource,
      setGridRefreshKey,
      selectedRecords,
      setGridSelection,
      availableButtons,
      windowId,
      viewData,
      onRefreshFunction,
      tab,
      record,
      graph,
    ]
  );

  // A selector's "+" opens its process as `view.openProcess` does. Stable identity (it reads the
  // latest controller), so the memoized parameter selectors do not re-render when it is rebuilt.
  const viewControllerRef = useRef(viewController);
  viewControllerRef.current = viewController;
  const openNestedProcess = useCallback(
    (params: OpenProcessParams) => viewControllerRef.current.openProcess(params),
    []
  );

  // Registry of the embedded grids' programmable handles, keyed by parameter
  // name. Each WindowReferenceGrid registers/unregisters its controller; the
  // resolver below lets any hook reach a grid through
  // `view.theForm.getItem('<param>').canvas.viewGrid`.
  const gridControllersRef = useRef<Map<string, GridController>>(new Map());
  const registerGrid = useCallback((paramKey: string, controller: GridController) => {
    gridControllersRef.current.set(paramKey, controller);
  }, []);
  const unregisterGrid = useCallback((paramKey: string) => {
    gridControllersRef.current.delete(paramKey);
  }, []);
  // Reads the live registry by-invocation (via parametersRef), so its identity is
  // stable and proxies need not rebuild when grids mount/unmount.
  const gridResolver = useCallback<GridResolver>(
    (name) => gridControllersRef.current.get(resolveFormKey(name, parametersRef.current)),
    []
  );

  // `view.messageBar` / `messageBar` is the in-modal banner (rendered by
  // <ProcessMessageBar/>); the same singleton handle reaches every hook.
  useParameterChangeHooks({
    form,
    parameters,
    context: scriptHookContext,
    messageBar,
    fieldController,
    viewController,
    viewData,
    gridResolver,
    // Suppress onChange hooks during the initial default/FIC seeding (same signal
    // the callout hooks use); Classic only fires onChange on a user change.
    enabled: open && !loading && !initializationLoading,
  });

  // Dictionary selection, validator and change functions of each grid parameter (see gridDictionaryHooks.ts).
  const gridDictionaryHooks = useMemo(() => {
    const map = new Map<string, GridDictionaryHooks>();
    const registry = (scriptHookContext.OB as OBShim | undefined)?.OnChangeRegistry;
    for (const param of Object.values(parameters)) {
      if (param.reference !== WINDOW_REFERENCE_ID) continue;
      const hooks = resolveGridDictionaryHooks({
        tab: windowReferenceTabOf(param),
        processId,
        parameterName: param.dBColumnName,
        ob: namedHookScope(scriptHookContext),
        runner: scriptHookContext[CLASSIC_HOOK_RUNNER] as ClassicHookRunner | undefined,
        registry,
      });
      map.set(param.id || param.name, hooks);
    }
    return map;
  }, [parameters, scriptHookContext, processId]);

  const gridLoadHooks = useMemo(() => {
    const map = new Map<string, CompiledParameterHook | null>();
    for (const param of Object.values(parameters)) {
      const body = selectParameterHookBody(param, "onGridLoad", namedHookScope(scriptHookContext));
      if (body) {
        map.set(param.id || param.name, compileParameterHook(body, scriptHookContext));
      }
    }
    return map;
  }, [parameters, scriptHookContext]);

  const handleGridUpdate = useCallback(
    (gridName: string, data: unknown) => {
      if (!Array.isArray(data)) return;
      setGridSelection((prev) => {
        const currentGrid = prev[gridName] || { _selection: [], _allRows: [] };
        return {
          ...prev,
          [gridName]: { ...currentGrid, _selection: data },
        };
      });
    },
    [setGridSelection]
  );

  useProcessCallouts({
    processId: processId || "",
    form,
    gridSelection,
    parameters,
    enabled: open && !loading && !initializationLoading,
    onGridUpdate: handleGridUpdate,
    dependencies: [rulesRegistered],
    selectedRecords,
  });

  // Generic server-side callout for REPORT_AND_PROCESS processes.
  // Replicates Classic's FormInitializationComponent MODE=CHANGE mechanism:
  // when any parameter changes, the FIC servlet is called and the response
  // (updated column values + display logic) is applied back to the form.
  // The tabId comes from the process metadata returned by meta/report-and-process.
  const ficTabId =
    type === PROCESS_TYPES.REPORT_AND_PROCESS
      ? ((processDefinition as Record<string, unknown>).tabId as string | undefined) || ""
      : "";

  const handleCalloutResponse = useCallback(
    (response: FICCalloutResponse) => {
      // Apply field value updates from the callout
      for (const [rawKey, rawValue] of Object.entries(response.columnValues)) {
        // Classic uses inp-prefixed keys; strip the prefix to find the form field
        const key = rawKey.startsWith("inp") ? rawKey.substring(3) : rawKey;

        // Try to match by dBColumnName first, then by name
        const param = Object.values(parameters).find(
          (p) => p.dBColumnName === key || p.dBColumnName === rawKey || p.name === key || p.name === rawKey
        );
        const formKey = param?.name || key;

        if (rawValue.value !== undefined) {
          form.setValue(formKey, rawValue.value, { shouldDirty: true, shouldValidate: false });
        }
        if (rawValue.identifier !== undefined) {
          form.setValue(`${formKey}$_identifier`, rawValue.identifier, { shouldDirty: false, shouldValidate: false });
        }
      }

      // Extract display/readonly logic updates from columnValues.
      // Classic FIC returns logic flags as entries with keys ending in _displaylogic / _readonly_logic.
      const newLogic: Record<string, boolean> = {};
      for (const [rawKey, rawValue] of Object.entries(response.columnValues)) {
        const lowerKey = rawKey.toLowerCase();
        if (lowerKey.endsWith("_displaylogic") || lowerKey.endsWith("_display_logic")) {
          const baseKey = rawKey.replace(/_display_?logic$/i, "");
          const param = Object.values(parameters).find((p) => p.dBColumnName === baseKey || p.name === baseKey);
          const logicKey = param?.name || baseKey;
          newLogic[`${logicKey}.display`] = rawValue.value === "Y";
        } else if (lowerKey.endsWith("_readonlylogic") || lowerKey.endsWith("_readonly_logic")) {
          const baseKey = rawKey.replace(/_readonly_?logic$/i, "");
          const param = Object.values(parameters).find((p) => p.dBColumnName === baseKey || p.name === baseKey);
          const logicKey = param?.name || baseKey;
          newLogic[`${logicKey}.readonly`] = rawValue.value === "Y";
        }
      }

      if (Object.keys(newLogic).length > 0) {
        setCalloutLogicFields((prev) => ({ ...prev, ...newLogic }));
      }
    },
    [parameters, form]
  );

  useProcessFICCallout({
    tabId: ficTabId,
    parameters,
    form,
    enabled: open && !!ficTabId && !loading && !initializationLoading,
    onCalloutResponse: handleCalloutResponse,
  });

  const initializationBlocksSubmit = Boolean(initializationError);

  const isOBUIAPPReport = processDefinition?.uIPattern === OBUIAPP_REPORT_UI_PATTERN;

  const hasMandatoryParametersWithoutValue = useMemo(() => {
    if (loading || initializationLoading) return false;

    // Visibility comes from the same source of truth as the rendered selector, so a
    // mandatory parameter hidden by its display logic (or an explicit override) does
    // not keep the button disabled — matching Classic, which validates visible fields.
    return Object.values(parameters).some((parameter) =>
      isMandatoryParameterMissing({
        parameter,
        formValues,
        isDisplayed: isParamDisplayedRef.current,
        // Report export buttons and Pick & Execute processes follow Classic
        // (`allRequiredParametersSet`): enabled only when every visible mandatory
        // parameter actually holds a value, not when it merely has a default expression.
        requireActualValue: isOBUIAPPReport || isPE,
      })
    );
    // logicFields is read indirectly through isParamDisplayedRef; keep it in deps so
    // the check recomputes when a callout/script toggles a parameter's visibility.
  }, [loading, initializationLoading, parameters, formValues, logicFields, isOBUIAPPReport, isPE]);

  const peGrids = useMemo(() => {
    if (!isPE) return [];
    return Object.values(parameters)
      .filter((p) => p.reference === WINDOW_REFERENCE_ID && p.window?.tabs)
      .map((p) => {
        const paramTab = p.window!.tabs![0] as Tab;
        const key = p.dBColumnName || p.name;
        return {
          selectedRows: gridSelection[key]?._selection ?? [],
          fields: paramTab?.fields,
        };
      });
  }, [isPE, parameters, gridSelection]);

  const { hasInvalidSelection } = useGridRowValidation({ grids: peGrids });

  // Grids whose selected rows hold a value a column validator rejected (Classic keeps Done disabled meanwhile).
  const [gridsWithValidatorErrors, setGridsWithValidatorErrors] = useState<Set<string>>(() => new Set());
  const handleValidatorErrorsChange = useCallback((gridKey: string, hasErrors: boolean) => {
    setGridsWithValidatorErrors((current) => {
      if (current.has(gridKey) === hasErrors) return current;
      const next = new Set(current);
      if (hasErrors) next.add(gridKey);
      else next.delete(gridKey);
      return next;
    });
  }, []);

  /**
   * Dismisses the dialog and resets it for the next open. Unconditional: the
   * pending guard below belongs to the *user-initiated* close only.
   */
  const performClose = useCallback(() => {
    setResult(null);
    setLoading(true);
    setParameters(initialProcessParameters(processDefinition));
    setShouldTriggerSuccess(false);
    onClose();
  }, [button.processDefinition.parameters, onClose]);
  performCloseRef.current = performClose;

  // User-initiated close (X, footer buttons, backdrop): refused while the process
  // is running, so a click cannot abandon an execution mid-flight.
  const handleClose = useCallback(() => {
    if (isPending) return;
    performClose();
  }, [isPending, performClose]);

  // -------------------------------------------------------------------------
  // Payload builders
  // -------------------------------------------------------------------------

  const {
    getMappedFormValues,
    resolveDocAction,
    getMergedProcessValues,
    getPopulatedGrids,
    buildProcessSpecificFields,
    buildWindowSpecificFields,
    getRecordIds,
  } = useProcessPayload({
    form,
    parameters,
    gridSelection,
    record: record ?? undefined,
    recordValues: recordValues ?? undefined,
    processId,
    selectedRecords: selectedRecords as EntityData[],
  });

  // -------------------------------------------------------------------------
  // Execution handlers
  // -------------------------------------------------------------------------

  const { handleExecute, handleReportProcessExecute, handleNavigateToTab } = useProcessExecution({
    processId,
    javaClassName,
    reportId: isOBUIAPPReport ? processDefinition.report?.id : undefined,
    windowId,
    tabId,
    etmetaOnprocess,
    onRefreshFunction,
    tab,
    callerField: callerFieldProp,
    externalParams,
    record: record ?? undefined,
    initialState: initialState ?? undefined,
    selectedRecords: selectedRecords as EntityData[],
    scriptContext: scriptHookContext,
    viewController,
    viewData,
    fieldController,
    gridResolver,
    button,
    parameters,
    form,
    token: token ?? undefined,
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
    hasWindowReference: isPE,
    availableButtons,
    isPending,
    shouldTriggerSuccess,
    startTransition,
    setResult,
    setLoading,
    setParameters,
    setShouldTriggerSuccess,
    setGridRefreshKey,
    initialParameters: button.processDefinition.parameters,
    fileParams,
  });

  // Register the action-dispatch handlers so migrated scripts
  // (OB.Utilities.Action.executeJSON) and the onProcess return path can turn
  // each classic response-action type into a side effect while this modal is open.
  useActionDispatchContext({
    // refreshGrid refetches the launching tab's grid (targeted, no reopen) —
    // never onSuccess, which closes/reloads the modal and would loop from onLoad.
    refreshParentGrid: useCallback(() => {
      if (tab?.id) refetchDatasource?.(tab.id);
    }, [refetchDatasource, tab?.id]),
    refreshLaunchingTab: refreshLaunchingTabAndParents,
    refreshModalGrid: useCallback(() => setGridRefreshKey((prev) => prev + 1), [setGridRefreshKey]),
    navigateToTab: handleNavigateToTab,
    // A script asking to close (openUrl's `closeModal`) is not a user abandoning a
    // running process: it is the process reporting it is done. It dispatches from
    // inside the execution transition, so `handleClose`'s pending guard would
    // always refuse it — leaving a direct-execute modal stuck on its overlay with
    // no chrome to dismiss.
    closeModal: performClose,
    token: token ?? "",
    // A process launched from a selector's "+" writes the record it creates back into it.
    callerField: callerFieldProp,
    active: open,
  });

  // Start each modal open with a clean message bar. The bar's lifetime is owned
  // here (not by ProcessMessageBar's unmount), so a message set by onLoad/onChange
  // survives the loading-spinner ↔ form transitions that mount/unmount the host.
  // The script-driven footer state is reset on the same open so it never leaks
  // between sessions.
  // A nested modal (stack entry) instead sets the launcher's message aside and restores it on close,
  // so each modal shows only its own messages, as each Classic popup has its own message bar.
  useEffect(() => {
    if (!open) return;
    setScriptButtonState(EMPTY_SCRIPT_BUTTON_STATE);
    clearScriptScope(scriptViewScopeRef.current);
    if (stackEntryId !== undefined) return isolateMessageBar();
    messageBar.hide();
  }, [open, stackEntryId]);

  // Clear any pending view.fireOnPause callbacks when the modal unmounts.
  useEffect(() => {
    const timers = onPauseTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // -------------------------------------------------------------------------
  // useEffect — onLoad execution
  // -------------------------------------------------------------------------

  /**
   * Dispatches the raw result from an onLoad script to the appropriate state setters.
   * Returns true if processing should stop early (e.g., the result contained an error).
   */
  const handleOnLoadResult = useCallback(
    (result: Record<string, unknown>): boolean => {
      if (result.error) {
        const err = result.error as Record<string, unknown>;
        setResult({
          success: false,
          error: String(err.message ?? err.msgText ?? JSON.stringify(result.error)),
          data: result.error,
        });
        setLoading(false);
        return true; // stop early
      }

      // Direct-execute mode short-circuits the parameter flow: there is nothing
      // to seed or render, only onProcess to fire. Stop early so the loading
      // overlay stays up until the execution resolves.
      if (isDirectExecuteResult(result)) {
        setDirectExecuteRequested(true);
        return true;
      }

      if (result._gridSelection && typeof result._gridSelection === "object") {
        setGridSelection((prev) => applyGridSelection(prev, result._gridSelection as Record<string, string[]>));
      }

      // Store JS-returned filter expressions in a ref (no re-render trigger).
      // The value is picked up on the next natural render caused by setParameters below.
      if (result._filterExpressions && typeof result._filterExpressions === "object") {
        onLoadFilterExpressionsRef.current = result._filterExpressions as Record<string, Record<string, string>>;
      }

      if (result.autoSelectConfig) {
        setAutoSelectConfig(result.autoSelectConfig as AutoSelectConfig);
      }

      setParameters((prev) => updateParametersFromOnLoadResult(result, prev, form.setValue));
      return false;
    },
    [setGridSelection, form.setValue]
  );

  useEffect(() => {
    if (open && isPE) {
      const loadConfig = async () => {
        const combinedPayload = buildDefaultsRequestPayload(
          tab,
          record as Record<string, unknown> | null,
          recordValues,
          session,
          externalParams
        );
        await fetchConfig(combinedPayload);
      };
      loadConfig();
    }
  }, [fetchConfig, tab, record, recordValues, session, tabId, open, isPE, externalParams]);

  useEffect(() => {
    if (initializationError) {
      logger.warn("Process initialization error:", initializationError);
    }
    if (hasInitialData) {
      logger.debug("Process defaults loaded successfully", {
        processId,
        fieldsCount: Object.keys(initialState || {}).length,
        hasLogicFields: Object.keys(logicFields || {}).length > 0,
        hasFilterExpressions: Object.keys(filterExpressions || {}).length > 0,
      });
    }
  }, [initializationError, hasInitialData, processId, initialState, logicFields, filterExpressions]);

  useEffect(() => {
    const loadProcessMetadata = async () => {
      const hasParameters = Object.keys(button.processDefinition.parameters).length > 0;
      if (!open || hasParameters || !processId || loadingMetadata) return;

      try {
        setLoadingMetadata(true);
        setLoading(true);

        const slug = type === PROCESS_TYPES.PROCESS_DEFINITION ? "meta/process" : "meta/report-and-process";
        const response = await Metadata.client.post(`${slug}/${processId}`);

        if (response.ok && response.data) {
          const processData = response.data;

          if (processData.parameters) {
            processData.parameters = withUniqueParameterNames(processData.parameters);
            setParameters((prev) => {
              const merged = { ...processData.parameters };
              for (const [key, value] of Object.entries(prev)) {
                if (!merged[key]) merged[key] = value;
              }
              return merged;
            });
          }

          setProcessDefinition((prev) => ({
            ...prev,
            ...processData,
            parameters: processData.parameters || prev.parameters,
          }));
        }
      } catch (error) {
        logger.warn("Error loading process metadata:", error);
      } finally {
        setLoadingMetadata(false);
      }
    };

    loadProcessMetadata();
  }, [open, processId, button.processDefinition.parameters, type]);

  // Report and Process subtype with uipattern = "Pick and Execute" is not implemented.
  // Surface a warning and close the modal to avoid a broken render (no Window Reference
  // parameter → empty grid + no Done payload).
  useEffect(() => {
    if (!open) return;
    if (type !== PROCESS_TYPES.REPORT_AND_PROCESS) return;
    if (processDefinition?.uIPattern !== PICK_AND_EXECUTE_UI_PATTERN) return;
    toast.warning(t("process.pickAndExecuteNotImplemented"));
    onClose();
  }, [open, type, processDefinition?.uIPattern, t, onClose]);

  useEffect(() => {
    if (open) {
      setResult(null);
      setParameters(initialProcessParameters(button.processDefinition));
      setAutoSelectConfig(null);
      setAutoSelectApplied(false);
    } else {
      // Allow onLoad to run again the next time the modal opens.
      onLoadIdentityRef.current = null;
      // Same for direct-execute: re-arm both the request and its one-shot guard
      // so reopening the process runs it again instead of showing a dead overlay.
      setDirectExecuteRequested(false);
      directExecuteFiredRef.current = false;
    }
  }, [button.processDefinition.parameters, open]);

  useEffect(() => {
    // Runs the migrated onLoad scripts once per open session (keyed on the selected
    // record ids). Returns "stop" when fetchOptions must bail without scheduling the
    // trailing loading reset — either the identity was already processed (loading is
    // turned off here, mirroring the dedup path) or a script signalled an early stop
    // (loading intentionally left on) — and "done" once the scripts ran to completion.
    // Defined as a sibling of fetchOptions so it shares the same closure (no params).
    const runOnLoadScripts = async (): Promise<"stop" | "done"> => {
      const onLoadIdentity = `${processId}|${(selectedRecords ?? []).map((r) => r.id).join(",")}`;
      if (onLoadIdentityRef.current === onLoadIdentity) {
        setLoading(false);
        return "stop";
      }
      onLoadIdentityRef.current = onLoadIdentity;

      // The onLoad second argument is the canonical view: it carries the
      // data fields the migrated scripts read (selectedRecords, tabId, …) and
      // the full view surface (theForm, messageBar, refresh, windowId, …).
      // Built once and shared across every script so they operate on the same
      // form/view.
      const onLoadView = createViewProxy(createFormHandle(form), parameters, {
        messageBar,
        controller: fieldController,
        viewController,
        gridResolver,
        data: viewData,
        hookData: {
          selectedRecords,
          tabId: tab?.id || "",
          tableId: tab?.table || "",
          parentRecord: recordValues,
          // Mirrors classic SmartClient view.onRefreshFunction so migrated
          // scripts can call view.onRefreshFunction(view) to rebuild the modal.
          onRefreshFunction,
        },
      });

      for (const onLoadScript of onLoadScripts) {
        const result = await executeStringFunction(
          onLoadScript,
          scriptHookContext,
          button.processDefinition,
          onLoadView
        );

        if (result) {
          const shouldStop = handleOnLoadResult(result);
          if (shouldStop) return "stop";
        }
      }

      // onLoad ran post-seed; clear any validation error it or the seed raised
      // (e.g. a mandatory field flagged before its default landed) so the modal
      // opens clean, as Classic does. Normal onChange/submit validation is
      // unaffected afterwards. Complements the seed-settle clear (which covers
      // processes without an onLoad script).
      form.clearErrors();
      return "done";
    };

    const fetchOptions = async () => {
      if (!open) return;
      // Run onLoad (and the field validation it can trigger) only AFTER the async
      // process-defaults / FIC seed completes. Classic seeds synchronously before
      // onLoad; running it on an unseeded form leaves all context undefined, so
      // imperative show/hide (e.g. the multicurrency fields) no-ops and mandatory
      // fields flag on open. The effect re-runs once initializationLoading flips to
      // false (it is a dependency below).
      if (initializationLoading) return;
      // Wait for the module extension scripts, as Classic has its global JavaScript loaded before any process
      // opens: an onLoad bound to a module script must not run (or be skipped) before the scripts arrive.
      if (bindsModuleScripts && !uiExtensions.ready) return;

      try {
        setLoading(true);

        const gate = shouldRunProcessLifecycleHooks({ tab, callerField: callerFieldProp });
        const hasRunnableOnLoad = onLoadScripts.length > 0 && gate;

        // Run onLoad once per open session (keyed on the selected record ids, which
        // are stable across refetches), but only lock the identity when there is
        // actually something to run. A premature run — before the metadata fetch
        // populates `etmetaOnload`, so `onLoadScripts` is still empty — must NOT
        // consume the lock, or the later run that has the scripts would be skipped.
        // Locking on a real run still prevents a script-triggered parent-grid
        // refresh from re-firing onLoad (which would loop).
        if (hasRunnableOnLoad) {
          const outcome = await runOnLoadScripts();
          if (outcome === "stop") return;
        }

        setTimeout(() => setLoading(false), 300);
      } catch (error) {
        logger.warn("Error loading parameters:", error);
        setLoading(false);
      }
    };

    fetchOptions();
  }, [
    button.processDefinition,
    onRefreshFunction,
    open,
    selectedRecords,
    recordValues,
    tab,
    onLoadScripts,
    scriptHookContext,
    handleOnLoadResult,
    form,
    parameters,
    fieldController,
    viewController,
    viewData,
    gridResolver,
    callerFieldProp,
    initializationLoading,
    bindsModuleScripts,
    uiExtensions.ready,
  ]);

  // Direct-execute: onLoad asked to run onProcess without showing a dialog.
  // Fires exactly once per open session; the ref (not state) guards it so the
  // re-render caused by handleExecute cannot schedule a second run.
  useEffect(() => {
    if (
      !shouldFireDirectExecute({ requested: directExecuteRequested, open, alreadyFired: directExecuteFiredRef.current })
    )
      return;
    directExecuteFiredRef.current = true;
    handleExecute();
  }, [directExecuteRequested, open, handleExecute]);

  // -------------------------------------------------------------------------
  // Auto-select logic
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!autoSelectConfig || autoSelectApplied) return;

    if (autoSelectConfig._gridSelection) {
      setGridSelection((prev) => {
        const next = { ...prev };
        for (const [tableKey, ids] of Object.entries(autoSelectConfig._gridSelection || {})) {
          next[tableKey] = {
            ...(next[tableKey] || { _selection: [], _allRows: [] }),
            _selection: Array.isArray(ids)
              ? ids.map(
                  (id) =>
                    ({
                      id: String(id),
                    }) as EntityData
                )
              : [],
          };
        }
        return next;
      });
      setAutoSelectApplied(true);
      return;
    }

    const tableKey = autoSelectConfig.table;
    const logic = autoSelectConfig.logic;
    if (!tableKey || !logic) return;

    const target = gridSelection[tableKey];
    if (!target || !Array.isArray(target._allRows) || target._allRows.length === 0) return;

    let valueToCompare = logic.value;
    if (logic.valueFromContext) {
      const selected = Object.values(selectedRecords || {})[0];
      valueToCompare = selected?.[logic.valueFromContext];
    }

    if (Array.isArray(logic.ids) && logic.ids.length > 0) {
      const idsSet = new Set(logic.ids.map((id) => String(id)));
      const matched = target._allRows.filter((row: unknown) => {
        const record = row as Record<string, unknown>;
        return idsSet.has(String(record?.id ?? record?.ID ?? record?.Id ?? row));
      });
      if (matched.length > 0) {
        setGridSelection((prev) => ({
          ...prev,
          [tableKey]: { ...prev[tableKey], _selection: matched },
        }));
        setAutoSelectApplied(true);
      }
      return;
    }

    const matchedRows = target._allRows.filter((row: unknown) => {
      const record = row as Record<string, unknown>;
      const rowValue = record?.[logic.field as string];

      switch (logic.operator) {
        case "=":
        case "==":
          return rowValue === valueToCompare;
        case "!=":
        case "<>":
          return rowValue !== valueToCompare;
        case ">":
          return typeof rowValue === "number" && typeof valueToCompare === "number" && rowValue > valueToCompare;
        case "<":
          return typeof rowValue === "number" && typeof valueToCompare === "number" && rowValue < valueToCompare;
        case "in": {
          if (!Array.isArray(valueToCompare)) return false;
          const typedArray = valueToCompare as (string | number | boolean)[];
          return typedArray.some((val) => val === rowValue);
        }
        default:
          return rowValue === valueToCompare;
      }
    });

    if (matchedRows.length > 0) {
      setGridSelection((prev) => ({
        ...prev,
        [tableKey]: { ...prev[tableKey], _selection: matchedRows },
      }));
      setAutoSelectApplied(true);
    }
  }, [autoSelectConfig, autoSelectApplied, gridSelection, selectedRecords]);

  // -------------------------------------------------------------------------
  // Render helpers
  // -------------------------------------------------------------------------

  const renderResponse = () => {
    if (!result) return null;
    if (isFinalSuccess) return null;

    if (result.keepOpen && result.success) {
      // Only render the success banner when the server explicitly emitted a
      // message via `responseActions[].showMsgInProcessView` (Classic UX:
      // silent on actions like Search that only refresh the grid).
      const parsed = buildSuccessBannerMessage(result.data, result.isHtml);
      if (!parsed) return null;
      return (
        <div className="p-3 rounded mb-4 border-l-4 bg-gray-50 border-(--color-success-main)">
          <h4 className="font-bold text-sm">{readBannerTitle(result.data) ?? t("process.completedSuccessfully")}</h4>
          <div className="border-(--color-active-40) rounded p-2">
            <ToastContent message={parsed.msgText} isHtml={parsed.isHtml} data-testid="ToastContent__761503" />
          </div>
        </div>
      );
    }

    const isWarning = result.messageType === "warning";
    // Anything reaching this branch is not a successful keepOpen result (handled above)
    // and not a fully-successful close (handled by isFinalSuccess) — so non-warning here
    // means the process actually failed.
    // Classic titled the message bar with the server's own title; the generic
    // headings stand in only when the response carries none.
    const msgTitle = readBannerTitle(result.data) ?? (isWarning ? t("process.warning") : t("process.processError"));
    const rawMsg =
      result.error ||
      (typeof result.data === "string" ? result.data : result.data?.msgText || result.data?.message) ||
      t("errors.internalServerError.title");
    const msgText = typeof rawMsg === "string" ? rawMsg : JSON.stringify(rawMsg);
    const isHtml = Boolean(result.isHtml) || /<[a-z][\s\S]*>/i.test(msgText);
    const borderColor = isWarning ? "border-(--color-warning-main)" : "border-(--color-error-main)";

    return (
      <div className={`p-3 rounded mb-4 border-l-4 bg-gray-50 ${borderColor}`}>
        <h4 className="font-bold text-sm">{msgTitle}</h4>
        <div className="border-(--color-active-40) rounded p-2">
          <ToastContent message={msgText} isHtml={isHtml} data-testid="ToastContent__761503" />
        </div>
        {isWarning && result.linkTabId && result.linkRecordId && (
          <button
            type="button"
            onClick={() => handleNavigateToTab(result.linkTabId as string, result.linkRecordId as string)}
            className="text-(--ui-link) underline hover:brightness-75 font-medium text-sm mt-1">
            {t("packing.checkStatus")}
          </button>
        )}
      </div>
    );
  };

  const getTabForParameter = useCallback(windowReferenceTabOf, []);

  const isWindowReferenceParameter = useCallback(
    (parameter: ProcessParameter) => parameter.reference === WINDOW_REFERENCE_ID,
    []
  );

  const resolveGroupTitle = useCallback((group: ProcessParameterGroup): string => group.identifier, []);

  const isParameterRenderable = useCallback(
    (parameter: ProcessParameter): boolean => {
      // @ts-ignore — `active` is not in the public ProcessParameter type but
      // the metadata payload carries it; mirroring the previous behaviour.
      if (parameter.active === false) return false;
      if (isBulkCompletion) {
        return isBulkParameterRenderable(parameter, logicFields);
      }
      if (parameter.reference === BUTTON_LIST_REFERENCE_ID || parameter.reference === BUTTON_REFERENCE_ID) {
        return false;
      }
      if (isWindowReferenceParameter(parameter)) {
        return evaluateWindowReferenceDisplay({
          parameter,
          logicFields,
          formValues,
          availableFormData,
          parameters,
          session,
          recordValues: recordValues || {},
          parentFields: tab?.fields,
          windowId,
        });
      }
      return true;
    },
    [
      isBulkCompletion,
      isWindowReferenceParameter,
      logicFields,
      formValues,
      availableFormData,
      parameters,
      session,
      recordValues,
      tab?.fields,
      windowId,
    ]
  );

  const renderScalarParameter = (parameter: ProcessParameter) => (
    <ProcessParameterSelector
      key={`param-${parameter.id || parameter.name}-${parameter.reference || "default"}`}
      parameter={parameter}
      logicFields={logicFields}
      labelOverrides={scriptLabelOverrides}
      parameters={parameters}
      recordValues={recordValues || undefined}
      parentFields={tab?.fields}
      selectedRecordsCount={selectedRecordsCount}
      onFileChange={handleFileChange}
      values={formValues}
      processId={processId}
      windowId={windowId}
      tab={tab ?? undefined}
      onOpenProcess={openNestedProcess}
      data-testid="ProcessParameterSelector__761503"
    />
  );

  const renderWindowReferenceParameter = (parameter: ProcessParameter) => {
    const parameterTab = getTabForParameter(parameter);
    return (
      <WindowReferenceGrid
        key={`window-ref-${parameter.id || parameter.name}-${gridRefreshKey}`}
        onValidatorErrorsChange={handleValidatorErrorsChange}
        parameter={parameter}
        parameters={parameters}
        selectedRecordsCount={selectedRecordsCount}
        onSelectionChange={setGridSelection}
        gridSelection={gridSelection}
        tabId={parameterTab?.id || ""}
        entityName={parameterTab?.entityName || ""}
        windowReferenceTab={parameterTab || windowReferenceTab}
        processConfig={stableProcessConfig}
        processConfigLoading={processConfigLoading}
        processConfigError={processConfigError}
        recordValues={recordValues}
        currentValues={formValues}
        originTab={tab}
        showTitle={false}
        onClose={onClose}
        processDefinition={button.processDefinition}
        onGridLoadHook={gridLoadHooks.get(parameter.id || parameter.name) ?? null}
        dictionaryHooks={gridDictionaryHooks.get(parameter.id || parameter.name)}
        gridLoadFormHandle={scriptFormHandle}
        messageBar={messageBar}
        viewController={viewController}
        viewData={viewData}
        onRegisterGrid={registerGrid}
        onUnregisterGrid={unregisterGrid}
        fieldController={fieldController}
        gridResolver={gridResolver}
        onRefreshFunction={onRefreshFunction}
        externalParams={externalParams}
        data-testid="WindowReferenceGrid__761503"
      />
    );
  };

  const renderGroupBody = (group: ProcessParameterGroup) => {
    const scalars = group.parameters.filter((p) => !isWindowReferenceParameter(p));
    const windowRefs = group.parameters.filter(isWindowReferenceParameter);
    return (
      <>
        {scalars.length > 0 && (
          <div className="grid auto-rows-auto grid-cols-3 gap-x-5 gap-y-2">{scalars.map(renderScalarParameter)}</div>
        )}
        {windowRefs.length > 0 && (
          <div className="w-full flex flex-col gap-4 mt-2">{windowRefs.map(renderWindowReferenceParameter)}</div>
        )}
      </>
    );
  };

  const renderGroup = (group: ProcessParameterGroup) => {
    if (group.id === DEFAULT_PROCESS_PARAM_GROUP_ID) {
      return (
        <div key={`group-${group.id}`} className="w-full">
          {renderGroupBody(group)}
        </div>
      );
    }
    // Classic hides a section whose fields are all hidden, unless a script shows or hides it explicitly. It stays
    // mounted (hidden) so its parameters keep registering exactly as before; only the header disappears.
    const section = scriptSections[group.id];
    if (!(section?.displayed ?? hasVisibleParameter(group, isWindowReferenceParameter, isParamDisplayedRef.current))) {
      return (
        <div key={`group-${group.id}`} hidden>
          {renderGroupBody(group)}
        </div>
      );
    }
    return (
      <CollapsibleSection
        key={`group-${group.id}`}
        title={resolveGroupTitle(group)}
        initiallyExpanded={!group.fieldGroupCollapsed}
        expanded={section?.expanded}
        data-testid="CollapsibleSection__761503">
        {renderGroupBody(group)}
      </CollapsibleSection>
    );
  };

  const renderParameters = () => {
    // When retryExecution=true (keepOpen), keep the form visible so the user can re-execute.
    // Only hide parameters when execution fully completed (isFinalSuccess).
    if (result?.success && !result?.keepOpen) return null;

    const visibleParameters = Object.values(parameters)
      .filter(isParameterRenderable)
      // "sequenceNumber" is set explicitly by the backend builder;
      // "seqno" is the fallback key emitted by some OpenBravo JSON serializer versions.
      .sort((a, b) => (Number(a.sequenceNumber ?? a.seqno) || 0) - (Number(b.sequenceNumber ?? b.seqno) || 0));

    const groups = groupProcessParametersByFieldGroup(visibleParameters);
    if (groups.length === 0) return null;

    return <div className="w-full flex flex-col gap-4 mb-4">{groups.map(renderGroup)}</div>;
  };

  const getActionButtonContent = () => {
    if (isPending) {
      return {
        icon: null,
        text: <span className="animate-pulse">{t("common.loading")}...</span>,
      };
    }
    if (isFinalSuccess) {
      return {
        icon: <CheckIcon fill="white" data-testid="CheckIcon__761503" />,
        text: t("process.completedSuccessfully"),
      };
    }
    return {
      icon: <CheckIcon fill="white" data-testid="CheckIcon__761503" />,
      text: t("common.execute"),
    };
  };

  const isActionButtonDisabled =
    isPending ||
    loadingMetadata ||
    initializationBlocksSubmit ||
    // A migrated onLoad may force-enable via view.okButton.enable(), overriding
    // only the "mandatory empty" reason (the case it resolves after populating).
    // Report and Process keeps the button enabled and validates on click (Classic
    // parity: the JS1 message is shown on submit, not by graying out the button).
    (type !== PROCESS_TYPES.REPORT_AND_PROCESS &&
      hasMandatoryParametersWithoutValue &&
      !scriptButtonState.okForceEnabled) ||
    isSubmitting ||
    !!isFinalSuccess ||
    (isPE && (hasInvalidSelection || gridsWithValidatorErrors.size > 0));

  // Mirror the live enabled state for the async view.okButton.isEnabled() reader.
  okEnabledRef.current = !isActionButtonDisabled;

  // Classic parity (OBProcessFileUpload): a selected file above the OBUIAPP_ProcessFileUploadMaxSize
  // preference is rejected on click, with the message in the in-modal banner, and nothing is sent.
  const handleExecuteGuarded = useCallback(
    (actionValue?: string) => {
      // Classic hides the message bar when the button is clicked, before validating: a previous size error
      // goes away once the file fits. Only that message is hidden, so other messages keep their behavior.
      if (fileSizeMessageRef.current && getMessageBarState() === fileSizeMessageRef.current) {
        messageBar.hide();
      }
      fileSizeMessageRef.current = null;
      const maxSize = getProcessFileUploadMaxSize();
      const oversizedFile = findOversizedFile(fileParams, maxSize);
      if (oversizedFile) {
        const params = [oversizedFile.name, String(maxSize)];
        messageBar.setMessage(
          "error",
          null,
          createI18N({ getLabel }).getLabel(PROCESS_FILE_MAX_SIZE_EXCEEDED_MESSAGE, params)
        );
        fileSizeMessageRef.current = getMessageBarState();
        return;
      }
      handleExecute(actionValue);
    },
    [fileParams, getLabel, handleExecute]
  );

  // Classic parity: a Report and Process validates its mandatory parameters on
  // click and shows AD_Message JS1 in the in-modal banner instead of posting when
  // a required field is empty. handleReportProcessExecute does not validate, so we
  // guard it here. Values are read at click time so the latest form state is used.
  const handleReportProcessExecuteGuarded = useCallback(() => {
    const missing = findMissingMandatoryParameters(parameters, form.getValues(), logicFields);
    if (missing.length > 0) {
      messageBar.setMessage("error", null, t("process.missingMandatoryFields"));
      return;
    }
    handleReportProcessExecute();
  }, [parameters, form, logicFields, handleReportProcessExecute, t]);

  const reportActions: ReportOutputFormat[] = getReportActions(isOBUIAPPReport ? processDefinition.report : undefined);

  /**
   * Chrome-less spinner shown while the modal has nothing for the user to do:
   * the custom component is still loading, or direct-execute is running.
   */
  const renderBareOverlay = () => (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50 p-4">
      <div className="bg-white rounded-lg shadow-lg p-8 flex items-center gap-3">
        <span className="animate-spin text-2xl">⟳</span>
        <span className="text-sm text-gray-600">{button.name}</span>
      </div>
    </div>
  );

  const renderModalContent = () => {
    if (moduleComponentRequest && isTopmostModal) {
      return (
        <ModuleComponentHost
          request={moduleComponentRequest}
          openTab={handleNavigateToTab}
          data-testid="ModuleComponentHost__761503"
        />
      );
    }

    // Direct-execute: no dialog at all while onProcess runs. Once a result lands
    // the standard chrome renders below so an error stays readable and closable.
    if (
      shouldRenderDirectExecuteOverlay({
        requested: directExecuteRequested,
        hasResult: !!result,
        hasMessage: hasMessageBarMessage,
      })
    ) {
      return renderBareOverlay();
    }

    // Classic parity: Report and Process popups show the process Help text in
    // their header; other process types keep their description. Uses the local
    // `processDefinition` state so the helpComment loaded by the metadata fetch
    // is reflected (button.processDefinition may not carry it).
    const headerDescription = resolveProcessModalDescription(processDefinition, type);

    return (
      <ProcessDefaultsReadyContext.Provider value={!initializationLoading}>
        <FormProvider {...form} data-testid="FormProvider__761503">
          <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50 p-4">
            <div
              className="bg-white rounded-lg shadow-lg w-full max-w-[90vw] max-h-[90vh] overflow-hidden flex flex-col"
              data-testid="process-modal">
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-200">
                <div className="flex flex-col gap-1">
                  <h3 id={titleId} className="text-lg font-bold" data-testid="process-modal-title">
                    {button.name}
                  </h3>
                  {!!headerDescription && <p className="text-sm text-gray-600">{headerDescription}</p>}
                </div>
                {!scriptButtonState.closeHidden && (
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label={t("common.close")}
                    className="p-1 rounded-full hover:bg-(--color-baseline-10)"
                    disabled={isPending}
                    data-testid="process-modal-close-button">
                    <CloseIcon data-testid="CloseIcon__761503" />
                  </button>
                )}
              </div>

              {/* Content */}
              <div className="flex-1 overflow-auto p-4 min-h-[12rem]">
                {/* In-modal message bar driven by migrated scripts (view.messageBar / messageBar). */}
                {/* Only the topmost modal shows the bar: a nested process's messages are its own. */}
                {isTopmostModal && <ProcessMessageBar data-testid="ProcessMessageBar__761503" />}
                <div
                  className={`relative h-full ${isPending ? "animate-pulse cursor-progress cursor-to-children" : ""}`}>
                  {(loading || initializationLoading) && !result && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10 transition-opacity duration-200">
                      <Loading data-testid="Loading__761503" />
                    </div>
                  )}
                  <div className="h-full">
                    {renderResponse()}
                    {renderParameters()}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <ProcessModalFooter
                isReportAndProcess={type === PROCESS_TYPES.REPORT_AND_PROCESS}
                isOBUIAPPReport={isOBUIAPPReport}
                reportActions={reportActions}
                showActions={!result || !isFinalSuccess}
                isPending={isPending}
                scriptButtonState={scriptButtonState}
                availableButtons={availableButtons}
                isActionButtonDisabled={Boolean(isActionButtonDisabled)}
                getActionButtonContent={getActionButtonContent}
                onClose={handleClose}
                onExecute={handleExecuteGuarded}
                onReportProcessExecute={handleReportProcessExecuteGuarded}
                t={t}
                getLabel={getLabel}
                data-testid="ProcessModalFooter__761503"
              />
            </div>
          </div>
        </FormProvider>
      </ProcessDefaultsReadyContext.Provider>
    );
  };

  return (
    <>
      {open && !isFinalSuccess && (
        <>
          <Modal
            open={open && !isFinalSuccess}
            onClose={handleClose}
            ariaLabelledBy={titleId}
            data-testid="Modal__761503">
            {renderModalContent()}
          </Modal>
          {/* Host for migrated-script dialogs (confirm/warn/say); unmounts with the modal. Only the
              topmost modal renders it, so a nested process's dialog is not drawn twice. */}
          {isTopmostModal && <ProcessDialogHost data-testid="ProcessDialogHost__761503" />}
          {/* Host for action-time dynamic parameter forms (openDynamicForm); unmounts with the modal. */}
          <ParameterDialogHost data-testid="ParameterDialogHost__761503" />
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// ProcessDefinitionModal — default export with null guard
// ---------------------------------------------------------------------------

/**
 * ProcessDefinitionModal - Main export component with null check
 *
 * Provides a guard against null button props and forwards all props to the content component.
 */
export default function ProcessDefinitionModal({ button, ...props }: ProcessDefinitionModalProps) {
  // Every parameter needs its own form field: parameters sharing a name get unique keys.
  const uniqueButton = useMemo(() => withUniqueButtonParameters(button), [button]);
  if (!uniqueButton) return null;
  return (
    <ProcessDefinitionModalContent
      {...props}
      button={uniqueButton}
      data-testid="ProcessDefinitionModalContent__761503"
    />
  );
}

/** The button with its process parameters keyed uniquely; the same button when they already are. */
function withUniqueButtonParameters<T extends ProcessDefinitionModalProps["button"]>(button: T): T {
  const parameters = button?.processDefinition?.parameters;
  if (!button || !parameters) return button;
  const unique = withUniqueParameterNames(parameters);
  if (unique === parameters) return button;
  return { ...button, processDefinition: { ...button.processDefinition, parameters: unique } };
}
