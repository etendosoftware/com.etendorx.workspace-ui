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
 * Names shared by the hook binding (`classicFunctionNames.ts`) and the migration tooling (`migration/`). Kept free
 * of imports so the tooling can load it outside the application.
 */

export type HookKind = "onLoad" | "onProcess" | "onRefresh" | "onParameterChange" | "onGridLoad";

/**
 * Functions a grid parameter's tab and fields name in the Application Dictionary: the tab selection function
 * (`AD_Tab.EM_OBUIAPP_Selection`), a column validator (`AD_Field.EM_OBUIAPP_Validator`) and a column change function
 * (`AD_Field.OnChangeFunction`).
 */
export type GridHookKind = "onGridSelection" | "onCellValidate" | "onCellChange";

/** Every kind of hook the runner calls. */
export type InvokedHookKind = HookKind | GridHookKind;

/** Namespace, under `OB`, of the hooks registered by identifier. */
export const NEW_UI_REGISTRY = "NewUI";
export const PROCESS_REGISTRY = "processes";
export const PARAMETER_REGISTRY = "parameters";

export type RegistryName = typeof PROCESS_REGISTRY | typeof PARAMETER_REGISTRY;

/** A Classic function name: `OB` followed by identifiers. Only such names are turned into code. */
export const CLASSIC_NAME_PATTERN = /^OB(?:\.[A-Za-z_$][\w$]*)+$/;

/** Name, under `OB.NewUI`, of the function that marks a hook written with the New UI signature. */
export const NEW_UI_SIGNATURE_MARKER = "newUiSignature";

/**
 * Flag of a function written with the New UI signature (`(process, view)` for onLoad and onProcess) and bound by its
 * Classic name: the runner calls it with the New UI arguments instead of the Classic ones.
 */
export const NEW_UI_SIGNATURE = Symbol.for("etendo.newUiSignature");

/**
 * Marks a function as written with the New UI signature, as `OB.NewUI.newUiSignature(fn)` in a module file.
 *
 * @returns the same function, so the call wraps the code without changing its text
 */
export function markNewUiSignature<T>(fn: T): T {
  if (typeof fn === "function") {
    Object.defineProperty(fn, NEW_UI_SIGNATURE, { value: true, configurable: true });
  }
  return fn;
}

/** Whether a function was marked with {@link markNewUiSignature}. */
export function hasNewUiSignature(fn: unknown): boolean {
  return typeof fn === "function" && (fn as unknown as Record<symbol, unknown>)[NEW_UI_SIGNATURE] === true;
}
