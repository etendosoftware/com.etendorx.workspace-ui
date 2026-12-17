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
 * Calling conventions of the hooks bound to functions of the module extension scripts.
 *
 * Every hook path of the dialog calls its hook with the New UI arguments (`(process, view)` for onLoad and onProcess,
 * `(grid, view, parameters)` for onGridLoad, ...). The runner (`classicFunctionNames.ts`) turns those arguments into
 * the ones the bound function expects, chosen by the convention of the binding:
 * - `NEW_UI`: the New UI arguments as they are (functions registered by identifier under `OB.NewUI`);
 * - `CLASSIC`: the arguments and `this` Classic passes (functions bound by their Classic name);
 * - `MANUAL`: the Classic call of a manual process handler.
 *
 * A function marked with `OB.NewUI.newUiSignature(fn)` always gets the New UI arguments.
 */

import { callManualHandler } from "@/utils/processes/definition/manualHandler";
import { hasNewUiSignature, type InvokedHookKind } from "@/utils/processes/definition/registryNames";

export const HOOK_CONVENTION = {
  NEW_UI: "newUi",
  CLASSIC: "classic",
  MANUAL: "manual",
} as const;

export type HookConvention = (typeof HOOK_CONVENTION)[keyof typeof HOOK_CONVENTION];

/**
 * Calls a bound function with the arguments the hook path passed (the New UI ones), turned into the ones the
 * function expects. `ob` is the dialog's `OB`.
 */
export type HookInvoker = (fn: CallableFunction, args: unknown[], ob?: unknown) => unknown;

/** Calls a bound function with a given `this`, as Classic calls its hooks as methods. */
function callWithThis(fn: CallableFunction, receiver: unknown, ...args: unknown[]): unknown {
  return (fn as (this: unknown, ...callArgs: unknown[]) => unknown).call(receiver, ...args);
}

/** The New UI call: the arguments as the hook path passed them. */
export const callWithNewUiArguments: HookInvoker = (fn, args) => fn(...args);

/**
 * What a Classic onProcess resolves to when it calls `clientSideValidationFail()`: the process does not run and no
 * message is shown (the script already showed its own, if any), as in Classic.
 */
export const CLASSIC_VALIDATION_FAILED = Object.freeze({ severity: "error" });

/** The parts of the onProcess view a Classic onProcess is called with. */
interface ClassicProcessView {
  buttonValue?: string;
  _buttonValue?: string;
  executeProcess?: (actionValue?: string) => Promise<unknown>;
}

/**
 * Calls a Classic onProcess (`clientSideValidation`): `fn(view, actionHandlerCall, clientSideValidationFail,
 * additionalInfo)` with `this = view`. Classic does not use its return value: the script decides, now or later (after
 * a `confirm`), by calling one of the two functions. The result settles with the first call:
 * - `actionHandlerCall()` runs the process as the standard execution (`view.executeProcess`), and resolves with its
 *   response, which the dialog handles as any execution;
 * - `clientSideValidationFail()` resolves with {@link CLASSIC_VALIDATION_FAILED}.
 * A script that calls neither leaves the execution pending, as Classic leaves the buttons disabled.
 */
export function callClassicOnProcess(fn: CallableFunction, view: ClassicProcessView): Promise<unknown> {
  const buttonValue = view.buttonValue ?? view._buttonValue;
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (result: () => unknown) => {
      if (!settled) {
        settled = true;
        resolve(result());
      }
    };
    const actionHandlerCall = () => settle(() => view.executeProcess?.(buttonValue));
    const clientSideValidationFail = () => settle(() => CLASSIC_VALIDATION_FAILED);
    try {
      callWithThis(fn, view, view, actionHandlerCall, clientSideValidationFail, { buttonValue });
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Classic calls by hook kind, from the New UI arguments of each hook path. A kind without an entry keeps the New UI
 * call: Classic calls a parameter change function `(item, view, form, grid)` too, and the grid dictionary functions
 * are already called with their Classic arguments (see `gridDictionaryHooks.ts`).
 */
const CLASSIC_INVOKERS: Partial<Record<InvokedHookKind, HookInvoker>> = {
  // New UI `(process, view)`; Classic `onLoadFunction(view)` with `this = view`.
  onLoad: (fn, [, view]) => callWithThis(fn, view, view),
  // New UI `(process, view)`; Classic `clientSideValidation(view, actionHandlerCall, fail, additionalInfo)`.
  onProcess: (fn, [, view]) => callClassicOnProcess(fn, view as ClassicProcessView),
  // Same `(view)`; Classic calls it as a method of the view.
  onRefresh: (fn, [view]) => callWithThis(fn, view, view),
  // New UI `(grid, view, parameters)`; Classic `onGridLoadFunction(grid)` with `this = grid`.
  onGridLoad: (fn, [grid]) => callWithThis(fn, grid, grid),
};

/**
 * The invoker of a bound function.
 *
 * @param kind       the hook kind
 * @param convention the convention of the binding
 * @param fn         the bound function
 */
export function invokerFor(kind: InvokedHookKind, convention: HookConvention, fn: CallableFunction): HookInvoker {
  if (convention === HOOK_CONVENTION.NEW_UI || hasNewUiSignature(fn)) {
    return callWithNewUiArguments;
  }
  if (convention === HOOK_CONVENTION.MANUAL) {
    return callManualHandler;
  }
  return CLASSIC_INVOKERS[kind] ?? callWithNewUiArguments;
}
