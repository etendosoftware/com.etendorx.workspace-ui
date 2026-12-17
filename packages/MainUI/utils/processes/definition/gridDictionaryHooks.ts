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
 * Functions the Application Dictionary names for a grid parameter of a process, bound by their Classic names to the
 * functions of the module files, as Classic binds them in the Pick & Execute grid:
 * - the tab selection function (`AD_Tab.EM_OBUIAPP_Selection`), called `(grid, record, state)` on every row
 *   selected or deselected;
 * - a column validator (`AD_Field.EM_OBUIAPP_Validator`), called `(item, validator, value, record)` on a user edit;
 *   returning `false` rejects the value;
 * - a column change function (`AD_Field.OnChangeFunction`), called `(item, view, form, grid)` after an edit, in the
 *   chain of `OB.OnChangeRegistry` for the grid (`grid.ID`) and `<parameter>$<column>`.
 *
 * A function a script registers for a column from its own code (`grid.setColumnValidator`,
 * `grid.setColumnOnChange`) replaces the dictionary one for that column.
 */

import type { Tab } from "@workspaceui/api-client/src/api/types";
import {
  FIELD_SEPARATOR,
  type OBOnChangeRegistry,
  type OnChangeFunction,
  withDictionaryDefault,
} from "@/utils/ob/onChangeRegistry";
import { bindsClassicName, type ClassicHookRunner } from "@/utils/processes/definition/classicFunctionNames";
import { HOOK_CONVENTION } from "@/utils/processes/definition/hookConventions";
import type { GridHookKind } from "@/utils/processes/definition/registryNames";
import type { ColumnOnChange, ColumnValidator } from "@/utils/processes/definition/scriptProxies";

/** A grid tab as the metadata delivers it, with the Classic selection, new-row and remove-row function names. */
type GridTab = Pick<Tab, "fields"> & {
  oBUIAPPSelection?: string | null;
  oBUIAPPNewFn?: string | null;
  obuiappRemovefn?: string | null;
};

/** Classic `selectionFn(grid, record, state)`. */
export type GridSelectionFunction = (grid: unknown, record: unknown, state: boolean) => unknown;

/** Classic `newFn(grid)` (`AD_Tab.EM_OBUIAPP_NewFn`): the values of a row the user adds. */
export type GridNewRowFunction = (grid: unknown) => unknown;

/** Classic `removeFn(grid, rowNum, record)` (`AD_Tab.EM_OBUIAPP_Removefn`): `false` keeps the row. */
export type GridRemoveRowFunction = (grid: unknown, rowNum: number, record: unknown) => unknown;

/** The dictionary functions of a grid parameter, and where its column change chain is registered. */
export interface GridDictionaryHooks {
  /** `OB.OnChangeRegistry` id of the grid, also exposed as `grid.ID`. */
  registryId: string;
  /** Name of the grid parameter (`grid.parameterName`): column keys are `<parameterName>$<column>`. */
  parameterName: string;
  registry?: OBOnChangeRegistry;
  selection?: GridSelectionFunction;
  newRow?: GridNewRowFunction;
  removeRow?: GridRemoveRowFunction;
  validators: ReadonlyMap<string, ColumnValidator>;
  onChange: ReadonlyMap<string, OnChangeFunction>;
}

export interface GridDictionaryHooksSource {
  tab?: GridTab | null;
  processId: string;
  /** The grid parameter's column name. */
  parameterName: string;
  /** The dialog's `OB`, when the process binds module scripts. */
  ob?: unknown;
  runner?: ClassicHookRunner;
  registry?: OBOnChangeRegistry;
}

/** The stable `OB.OnChangeRegistry` id of a grid parameter of a process (Classic `grid.ID`). */
export function gridRegistryId(processId: string, parameterName: string): string {
  return `${processId}${FIELD_SEPARATOR}${parameterName}`;
}

/** A function that calls the runner for a Classic name, with the Classic convention. */
function boundTo<T>(kind: GridHookKind, name: string, runner: ClassicHookRunner): T {
  return ((...args: unknown[]) => runner(kind, name, args, HOOK_CONVENTION.CLASSIC)) as T;
}

/** The trimmed name, when it is set and the process binds module scripts that implement it. */
function boundName(name: string | null | undefined, ob: unknown): string | undefined {
  const trimmed = name?.trim();
  return trimmed && bindsClassicName(trimmed, ob) ? trimmed : undefined;
}

/**
 * The column functions of one kind, by the property name of their column. The grid names a column by the key of
 * its field in the tab metadata, which can differ from `hqlName` (an HQL-based table names the property after its
 * alias, `realpayment`, while `hqlName` says `realPayment`), so each function is found by both names.
 */
function columnFunctions<T>(
  tab: GridTab | null | undefined,
  read: (field: Tab["fields"][string]) => string | null | undefined,
  kind: GridHookKind,
  ob: unknown,
  runner: ClassicHookRunner
): Map<string, T> {
  const functions = new Map<string, T>();
  for (const [key, field] of Object.entries(tab?.fields ?? {})) {
    const name = boundName(read(field), ob);
    if (name) {
      const bound = boundTo<T>(kind, name, runner);
      functions.set(key, bound);
      if (field.hqlName && !functions.has(field.hqlName)) {
        functions.set(field.hqlName, bound);
      }
    }
  }
  return functions;
}

/** The dictionary functions of a grid parameter. Without `ob` and `runner` it has none, only the registry chain. */
export function resolveGridDictionaryHooks(source: GridDictionaryHooksSource): GridDictionaryHooks {
  const { tab, processId, parameterName, ob, runner, registry } = source;
  const hooks: GridDictionaryHooks = {
    registryId: gridRegistryId(processId, parameterName),
    parameterName,
    registry,
    validators: new Map(),
    onChange: new Map(),
  };
  if (!ob || !runner) {
    return hooks;
  }
  const selectionName = boundName(tab?.oBUIAPPSelection, ob);
  const newRowName = boundName(tab?.oBUIAPPNewFn, ob);
  const removeRowName = boundName(tab?.obuiappRemovefn, ob);
  return {
    ...hooks,
    selection: selectionName ? boundTo<GridSelectionFunction>("onGridSelection", selectionName, runner) : undefined,
    newRow: newRowName ? boundTo<GridNewRowFunction>("onGridNewRow", newRowName, runner) : undefined,
    removeRow: removeRowName ? boundTo<GridRemoveRowFunction>("onGridRemoveRow", removeRowName, runner) : undefined,
    validators: columnFunctions<ColumnValidator>(tab, (field) => field.obuiappValidator, "onCellValidate", ob, runner),
    onChange: columnFunctions<OnChangeFunction>(tab, (field) => field.onChangeFunction, "onCellChange", ob, runner),
  };
}

/**
 * The change functions of a grid column, in execution order: the one a script registered with
 * `grid.setColumnOnChange` alone, or else the `OB.OnChangeRegistry` chain with the dictionary function.
 */
export function columnOnChangeChain(
  hooks: GridDictionaryHooks | undefined,
  explicit: ColumnOnChange | undefined,
  column: string
): OnChangeFunction[] {
  if (explicit) {
    return [explicit as OnChangeFunction];
  }
  if (!hooks) {
    return [];
  }
  const key = `${hooks.parameterName}${FIELD_SEPARATOR}${column}`;
  return withDictionaryDefault(hooks.registry?.getEntries(hooks.registryId, key), hooks.onChange.get(column));
}

/** The validator of a grid column: the one a script registered with `grid.setColumnValidator`, or the dictionary one. */
export function columnValidatorFor(
  hooks: GridDictionaryHooks | undefined,
  explicit: ReadonlyMap<string, ColumnValidator>,
  column: string
): ColumnValidator | undefined {
  return explicit.get(column) ?? hooks?.validators.get(column);
}
