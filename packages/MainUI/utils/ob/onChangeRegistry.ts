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
 * `OB.OnChangeRegistry`: the Classic registry of change functions per field (`ob-function-registry.js`,
 * `ob-onchange-registry.js`). A module registers any number of functions for a field of a process (or of a grid
 * column), besides the one the Application Dictionary names:
 *
 * ```js
 * OB.OnChangeRegistry.register(processId, 'c_currency_id', fn, 'myModuleCurrency');
 * ```
 *
 * The functions run in ascending `sort` order (100 when not set) with `(item, view, form, grid)`; one returning
 * `false` stops the rest. Registering a function with an id already present replaces it. The dictionary function
 * takes part as the entry `'default'` with sort 50, so a module can run before or after it, or replace it.
 */

/** Classic `OB.Constants.FIELDSEPARATOR`, also the separator of a grid column's key: `<parameter>$<column>`. */
export const FIELD_SEPARATOR = "$";

/** Id under which the dictionary change function takes part in the chain (Classic `'default'`). */
export const DEFAULT_ENTRY_ID = "default";

/** Sort of the dictionary change function (Classic `field.onChangeFunction.sort = 50`). */
export const DICTIONARY_SORT = 50;

/** Sort of a registered function that sets none (Classic default). */
const DEFAULT_SORT = 100;

/** A registered change function, with the Classic `id` and `sort` properties. */
export type OnChangeFunction = ((item: unknown, view: unknown, form: unknown, grid: unknown) => unknown) & {
  id?: string;
  sort?: number;
};

/** What a field is named by: its name, or the item (a grid column's item names its grid). */
export type OnChangeElement = string | { name?: string; grid?: { parameterName?: string } | null };

export interface OBOnChangeRegistry {
  register: (registryId: string, element: string, callback: OnChangeFunction, id?: string) => void;
  /** The functions of a field, in execution order, or `undefined` when it has none (Classic contract). */
  getEntries: (registryId: string, element: OnChangeElement) => OnChangeFunction[] | undefined;
  hasOnChange: (registryId: string, element: OnChangeElement) => boolean;
  call: (registryId: string, element: OnChangeElement, view: unknown, form: unknown, grid: unknown) => void;
}

/** The key of a field in the registry: its name, or `<parameter>$<name>` for a grid column. */
export function fieldKey(element: OnChangeElement): string {
  if (typeof element === "string") {
    return element;
  }
  const name = element.name ?? "";
  const gridName = element.grid?.parameterName;
  return gridName ? `${gridName}${FIELD_SEPARATOR}${name}` : name;
}

function bySort(entries: OnChangeFunction[]): OnChangeFunction[] {
  return [...entries].sort((first, second) => (first.sort ?? DEFAULT_SORT) - (second.sort ?? DEFAULT_SORT));
}

/**
 * Runs change functions in order with `args`, stopping after one that returns `false`.
 *
 * @param entries the functions, already in execution order
 * @param args    `(item, view, form, grid)`
 */
export function runOnChangeChain(entries: readonly OnChangeFunction[], args: Parameters<OnChangeFunction>): void {
  for (const entry of entries) {
    if (entry(...args) === false) {
      return;
    }
  }
}

/**
 * The functions of a field with the dictionary change function in its Classic place (`'default'`, sort 50). A
 * function a module registered as `'default'` replaces it, as in Classic.
 *
 * @param entries    the functions registered for the field
 * @param dictionary the function the Application Dictionary names for the field, when there is one
 */
export function withDictionaryDefault(
  entries: readonly OnChangeFunction[] | undefined,
  dictionary?: OnChangeFunction | null
): OnChangeFunction[] {
  const registered = entries ?? [];
  if (!dictionary || registered.some((entry) => entry.id === DEFAULT_ENTRY_ID)) {
    return [...registered];
  }
  const dictionaryEntry: OnChangeFunction = Object.assign(
    (...args: Parameters<OnChangeFunction>) => dictionary(...args),
    { id: DEFAULT_ENTRY_ID, sort: DICTIONARY_SORT }
  );
  return bySort([...registered, dictionaryEntry]);
}

/** A new, empty `OB.OnChangeRegistry` (one per process dialog, like the rest of `OB`). */
export function createOnChangeRegistry(): OBOnChangeRegistry {
  const registries = new Map<string, Map<string, OnChangeFunction[]>>();

  const getEntries = (registryId: string, element: OnChangeElement) =>
    registries.get(registryId)?.get(fieldKey(element));

  const register = (registryId: string, element: string, callback: OnChangeFunction, id?: string) => {
    if (id && !callback.id) {
      callback.id = id;
    }
    if (callback.sort !== 0 && !callback.sort) {
      callback.sort = DEFAULT_SORT;
    }
    const fields = registries.get(registryId) ?? new Map<string, OnChangeFunction[]>();
    registries.set(registryId, fields);
    const current = fields.get(element) ?? [];
    const replaced = current.some((entry) => entry.id !== undefined && entry.id === callback.id);
    const next = replaced
      ? current.map((entry) => (entry.id === callback.id ? callback : entry))
      : [...current, callback];
    fields.set(element, bySort(next));
  };

  return {
    register,
    getEntries,
    hasOnChange: (registryId, element) => (getEntries(registryId, element)?.length ?? 0) > 0,
    call: (registryId, element, view, form, grid) =>
      runOnChangeChain(getEntries(registryId, element) ?? [], [element, view, form, grid]),
  };
}
