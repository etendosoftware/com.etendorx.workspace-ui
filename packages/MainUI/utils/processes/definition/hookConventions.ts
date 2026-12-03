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

/** The New UI call: the arguments as the hook path passed them. */
export const callWithNewUiArguments: HookInvoker = (fn, args) => fn(...args);

/** Classic calls by hook kind. A kind without an entry keeps the New UI call. */
const CLASSIC_INVOKERS: Partial<Record<InvokedHookKind, HookInvoker>> = {};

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
