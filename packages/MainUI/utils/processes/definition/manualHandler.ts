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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/**
 * The handler of a manual process (`uipattern = 'M'`) bound by its Classic name.
 *
 * In Classic, the *Handler* of a manual process is the name of a JavaScript function (`OB.AEATSII.send`). Pressing
 * the button calls it as `handler(params, standardWindow)`, with `this = params`, and opens no dialog
 * (`ob-standard-window.js`, `openProcess`). When the process has no New UI code in its `EM_ETMETA_*` fields and a
 * module file defines that function, the New UI runs it the same way: the dialog executes directly (no parameters)
 * and closes once the handler finished. Messages the handler shows in its window go to the window notification.
 */

import type { ProcessDefinition } from "@workspaceui/api-client/src/api/types";
import { CLOSE_MODAL_RESULT_TYPE, DIRECT_EXECUTE_RESULT_TYPE } from "@/utils/processes/definition/directExecute";
import { MANUAL_UI_PATTERN, isManualProcess } from "@/utils/processes/definition/pickAndExecute";
import { CLASSIC_NAME_PATTERN } from "@/utils/processes/definition/registryNames";

/** onLoad of a bound manual process: execute directly, as Classic opens no dialog. */
export const DIRECT_EXECUTE_BODY = `() => ({ type: ${JSON.stringify(DIRECT_EXECUTE_RESULT_TYPE)} })`;

/** What the manual handler returns to the dialog once it finished: close without a result of its own. */
export const MANUAL_HANDLER_DONE = Object.freeze({ type: CLOSE_MODAL_RESULT_TYPE });

/** Response action that shows a message in the window (Classic `view.messageBar` of the launching window). */
const SHOW_MESSAGE_IN_VIEW = "showMsgInView";
/** Response action that fetches the records of the launching window's grid again. */
const REFRESH_GRID = "refreshGrid";

/** The parts of the onProcess `view` the handler's arguments are built from. */
interface ManualProcessView {
  processDefinition?: ProcessDefinition;
  windowId?: string;
  sourceView?: unknown;
  hookData?: { selectedRecords?: unknown[] };
  openProcess?: unknown;
}

interface ActionSource {
  Utilities?: { Action?: { executeJSON?: (actions: unknown[]) => unknown } };
}

/** The Classic call of a manual handler: `handler(params, standardWindow)`. */
export interface ManualHandlerCall {
  params: Record<string, unknown>;
  standardWindow: Record<string, unknown>;
}

/** Whether a process is a manual one whose handler is bound by its Classic name (it has no New UI field code). */
export function bindsManualHandler(processDefinition: ProcessDefinition): boolean {
  const handler = String(processDefinition.javaClassName ?? "").trim();
  return (
    isManualProcess(processDefinition) &&
    !String(processDefinition.etmetaOnload ?? "").trim() &&
    !String(processDefinition.etmetaOnprocess ?? "").trim() &&
    CLASSIC_NAME_PATTERN.test(handler)
  );
}

/** Runs response actions through the dialog's `OB`, as the window would. */
function runWindowActions(ob: unknown, actions: unknown[]): unknown {
  return (ob as ActionSource | undefined)?.Utilities?.Action?.executeJSON?.(actions);
}

/** A Classic message bar that shows its messages as a window notification. */
export function windowMessageBar(ob: unknown) {
  return {
    setMessage: (msgType: string, msgTitle: string | null, msgText: string) =>
      runWindowActions(ob, [{ [SHOW_MESSAGE_IN_VIEW]: { msgType, msgTitle, msgText } }]),
    hide: () => undefined,
  };
}

/**
 * Builds the Classic arguments of a manual handler from the onProcess view.
 *
 * @param view    the onProcess `view` of the dialog
 * @param handler the bound handler (`params.actionHandler`)
 * @param ob      the dialog's `OB`, to show the handler's window messages
 */
export function buildManualHandlerCall(view: ManualProcessView, handler: unknown, ob: unknown): ManualHandlerCall {
  const processDefinition = view.processDefinition;
  const sourceView = view.sourceView as Record<string, unknown> | undefined;
  // The launching tab's own reload keeps working after the dialog closed (a handler may reload it later, when a
  // popup it opened is closed); the window action is the fallback without a launching tab.
  const refreshGrid =
    typeof sourceView?.refresh === "function"
      ? (sourceView.refresh as () => unknown)
      : () => runWindowActions(ob, [{ [REFRESH_GRID]: {} }]);
  const contextView = {
    ...sourceView,
    // Classic `view.activeView.tabId`: the tab the process was launched from.
    tabId: sourceView?.tabId ?? sourceView?.id,
    viewGrid: {
      getSelectedRecords: () => view.hookData?.selectedRecords ?? [],
      refreshGrid,
    },
    messageBar: windowMessageBar(ob),
    // Classic `view.view.refresh()`: reloads the launching tab.
    refresh: refreshGrid,
  };
  const params = {
    paramWindow: true,
    processId: processDefinition?.id,
    windowId: view.windowId,
    windowTitle: processDefinition?.name,
    uiPattern: MANUAL_UI_PATTERN,
    actionHandler: handler,
    button: {
      contextView,
      realTitle: processDefinition?.name,
      // Classic `button.closeProcessPopup()`: closes the process popup and reloads the launching tab. A manual process
      // has no popup of its own (the dialog closes once the handler finished), so it reloads the tab.
      closeProcessPopup: refreshGrid,
    },
    processOwnerView: contextView,
  };
  const standardWindow = {
    openProcess: view.openProcess,
    view: contextView,
    activeView: contextView,
    // Classic `standardWindow.getProcessOwnerView(processId)`: the view whose button launched the process.
    getProcessOwnerView: () => contextView,
    // Classic `standardWindow.getView(tabId)`: the only tab reachable from the dialog is the launching one.
    getView: () => contextView,
    refresh: refreshGrid,
  };
  return { params, standardWindow };
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as PromiseLike<unknown> | null)?.then === "function";
}

/**
 * Calls a manual handler the Classic way and tells the dialog to close once it finished.
 *
 * @param handler the bound handler
 * @param args    the onProcess arguments the dialog passed: `(processDefinition, view)`
 * @param ob      the dialog's `OB`
 */
export function callManualHandler(handler: CallableFunction, args: unknown[], ob: unknown): unknown {
  const view = (args[1] ?? {}) as ManualProcessView;
  const { params, standardWindow } = buildManualHandlerCall(view, handler, ob);
  const result = (handler as (...args: unknown[]) => unknown).call(params, params, standardWindow);
  return isThenable(result) ? Promise.resolve(result).then(() => MANUAL_HANDLER_DONE) : MANUAL_HANDLER_DONE;
}
