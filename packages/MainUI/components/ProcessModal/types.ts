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

import type { GridDictionaryHooks } from "@/utils/processes/definition/gridDictionaryHooks";
import type { ProcessConfigResponse } from "@/hooks/datasource/useProcessDatasourceConfig";
import type { CompiledParameterHook } from "@/utils/processes/definition/compileParameterHook";
import type {
  CallerField,
  FieldController,
  FormHandle,
  GridController,
  GridResolver,
  MessageBarHandle,
  ViewController,
  ViewData,
} from "@/utils/processes/definition/scriptProxies";
import type {
  Field,
  ProcessAction,
  ProcessDefinition,
  RefListField,
  EntityData,
  EntityValue,
  ProcessParameter,
  Tab,
} from "@workspaceui/api-client/src/api/types";
import type { MRT_Row, MRT_RowData, MRT_TableBodyRowProps, MRT_TableInstance } from "material-react-table";
import type { GridSelectionUpdater, GridSelectionStructure } from "./ProcessDefinitionModal";
import type { PROCESS_TYPES } from "@/utils/processes/definition/constants";
import type { OnRefreshFunction } from "./processView";

export type ProcessType = (typeof PROCESS_TYPES)[keyof typeof PROCESS_TYPES] | "";

export interface BaseButton extends Field {
  id: string;
  name: string;
  action: string;
  enabled: boolean;
  visible: boolean;
}

export interface BaseProcessButton extends BaseButton {
  processId: string;
  buttonText: string;
  displayLogic?: string;
  processInfo: ProcessInfo;
}

export interface ProcessDefinitionButton extends BaseProcessButton {
  buttonRefList: RefListField[];
  processDefinition: ProcessDefinition;
}

export interface ProcessActionButton extends BaseProcessButton {
  buttonRefList: RefListField[];
  processAction: ProcessAction;
}

export type ProcessButton = ProcessDefinitionButton | ProcessActionButton;

export enum ProcessButtonType {
  PROCESS_DEFINITION = "processDefinition",
  PROCESS_ACTION = "processAction",
}

export interface ProcessResponse {
  responseActions?: Array<{
    showMsgInProcessView?: {
      msgType: string;
      msgTitle: string;
      msgText: string;
    };
    showMsgInView?: {
      msgType: string;
      msgTitle: string;
      msgText: string;
    };
  }>;
  /** Default true when absent. Triggers a parent grid refresh in Etendo Classic. */
  refreshParent?: boolean;
  /** Default false when absent. Keeps the popup open so the user can re-execute. */
  retryExecution?: boolean;
  showInIframe?: boolean;
  iframeUrl?: string;
  iframeFormParams?: Record<string, string> | null;
}

export interface MessageStylesType {
  bgColor: string;
  borderColor: string;
  textColor: string;
  buttonBg: string;
}

export interface ProcessIframeModalClosedProps {
  isOpen: false;
}

export interface ProcessIframeModalOpenProps {
  isOpen: true;
  url?: string;
  formParams?: Record<string, string> | null;
  title?: string;
  tabId: string;
  onProcessSuccess?: () => void;
  onClose: () => void;
  size?: "default" | "large";
}

export type ProcessIframeModalProps = ProcessIframeModalClosedProps | ProcessIframeModalOpenProps;

export const isIframeModalOpen = (props: ProcessIframeModalProps): props is ProcessIframeModalOpenProps => {
  return props.isOpen === true;
};

export interface ProcessDefinitionModalProps {
  onClose: () => void;
  open: boolean;
  button?: ProcessDefinitionButton | null;
  onSuccess?: () => void;
  onError?: () => void;
  type: ProcessType;
  keepOpenOnSuccess?: boolean;
  /** Optional record override — used when the caller already has the record data (e.g. from form context) and the TabContext may not provide it. */
  contextRecord?: Record<string, unknown>;
  /** Window id for a programmatically-opened process (e.g. a nested launch) when no TabContext supplies one. */
  windowId?: string;
  /** Window title for a programmatically-opened process (e.g. a nested launch). */
  windowTitle?: string;
  /** Launching field/button forwarded by a nested launch, so a nested script reaches `view.callerField.view`. */
  callerField?: CallerField;
  /** Tab a nested launch runs in when no TabContext supplies one (Classic `buttonOwnerView`). */
  ownerTab?: Tab;
  /** `externalParams` of a nested launch, added to the defaults context, the grid requests and `_params`. */
  externalParams?: Record<string, unknown>;
  /** Values of the launcher of a process opened from a selector's "+", added to the defaults context only. */
  callerContext?: Record<string, unknown>;
  /** Process-stack entry id of a nested launch (undefined for a modal opened outside the stack). */
  stackEntryId?: number;
}

export interface ProcessDefinitionModalContentProps extends ProcessDefinitionModalProps {
  button: NonNullable<ProcessDefinitionModalProps["button"]>;
}

export interface ProcessDeprecatedModallProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
}

export interface ProcessInfo {
  loadFunction: string;
  searchKey: string;
  clientSideValidation: string;
  _entityName: string;
  id: string;
  name: string;
  javaClassName: string;
  parameters: Array<{
    defaultValue: string;
    id: string;
    name: string;
  }>;
}

export type ListOption = { id: string; label: string; value: string };

export type ProcessParameters = Record<string, ProcessParameter>;

export interface ResponseMessage {
  msgText: string;
  msgTitle: string;
  msgType: string;
}

//Window References types

export type RecordValues = { [key: string]: EntityValue };
export interface WindowReferenceGridProps {
  /**
   * Tells the dialog whether a selected row of this grid holds a value its column validator rejected (Classic marks
   * the cell and keeps Done disabled until it is corrected).
   */
  onValidatorErrorsChange?: (gridKey: string, hasErrors: boolean) => void;
  parameter: ProcessParameter;
  parameters: Record<string, ProcessParameter>; // Added to enable generic parameter mapping
  selectedRecordsCount?: number;
  onSelectionChange: (selection: GridSelectionUpdater) => void;
  gridSelection: GridSelectionStructure;
  onClose?: () => void;
  entityName?: EntityValue;
  recordId?: EntityValue;
  tabId: string;
  windowReferenceTab: Tab;
  windowId?: string;
  processConfig?: ProcessConfigResponse | null;
  processConfigLoading: boolean;
  processConfigError: Error | null;
  recordValues: RecordValues | null;
  currentValues?: Record<string, unknown>; // Current form values for dynamic filtering
  fields?: Field[]; // Optional fields array for advanced field configuration
  showTitle?: boolean; // Whether to show the parameter name in the toolbar (default true)
  /** Parent process definition. Used for P&E layout detection; grid selection mode is driven by `windowReferenceTab.obuiappSelectionType`. */
  processDefinition?: ProcessDefinition;
  /** Compiled `etmetaOnGridLoad` hook for this grid parameter (null when unset). Invoked once per datasource load. */
  onGridLoadHook?: CompiledParameterHook | null;
  /**
   * Selection, validator and change functions the dictionary names for this grid (bound to the module files by their
   * Classic names), and the `OB.OnChangeRegistry` chain of its columns.
   */
  dictionaryHooks?: GridDictionaryHooks;
  /** Form adapter used to build the `view`/`form` proxies passed to `onGridLoad`. */
  gridLoadFormHandle?: FormHandle;
  /** Backing for `view.messageBar` inside `onGridLoad`. */
  messageBar?: MessageBarHandle;
  /** Bridge that makes the `view` action methods + footer chrome live inside `onGridLoad`. */
  viewController?: ViewController;
  /** Read-only environment data surfaced on the `view` inside `onGridLoad`. */
  viewData?: ViewData;
  /** Publishes this grid's programmable handle to the modal registry (keyed by parameter name). */
  onRegisterGrid?: (paramKey: string, controller: GridController) => void;
  /** Removes this grid's handle from the modal registry on unmount. */
  onUnregisterGrid?: (paramKey: string) => void;
  /** Makes `view.theForm` item mutations live inside `onGridLoad`. */
  fieldController?: FieldController;
  /** Resolves `view.theForm.getItem('<param>').canvas.viewGrid` inside `onGridLoad`. */
  gridResolver?: GridResolver;
  /** The process `onRefresh` hook, exposed as `view.onRefreshFunction` to the grid's scripts. */
  onRefreshFunction?: OnRefreshFunction;
  /** `externalParams` of a nested launch, sent as datasource request params (Classic parity). */
  externalParams?: Record<string, unknown>;
}

export type RowProps = (props: {
  isDetailPanel?: boolean;
  row: MRT_Row<EntityData>;
  table: MRT_TableInstance<EntityData>;
}) => Omit<MRT_TableBodyRowProps<MRT_RowData>, "staticRowIndex">;

export const isProcessActionButton = (button: ProcessButton): button is ProcessActionButton =>
  ProcessButtonType.PROCESS_ACTION in button;

export const isProcessDefinitionButton = (button: ProcessButton): button is ProcessDefinitionButton =>
  ProcessButtonType.PROCESS_DEFINITION in button;
