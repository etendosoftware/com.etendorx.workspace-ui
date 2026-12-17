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
 * The option requests of the selectors of each process dialog, so a script can ask a selector for its options again
 * (Classic `item.fetchData(callback)`). Each selector registers how it requests its options, under the form of its
 * dialog (react-hook-form's `control`, stable for the form) and its field name.
 */

/** Requests a selector's options again, from the first page, with the current values of the form. */
export type OptionsFetcher = () => Promise<Record<string, unknown>[]>;

const fetchers = new WeakMap<object, Map<string, OptionsFetcher>>();

/**
 * Registers the option request of a selector.
 *
 * @returns the function that removes it
 */
export function registerOptionsFetcher(form: object, name: string, fetcher: OptionsFetcher): () => void {
  let byName = fetchers.get(form);
  if (!byName) {
    byName = new Map();
    fetchers.set(form, byName);
  }
  byName.set(name, fetcher);
  return () => {
    if (byName.get(name) === fetcher) byName.delete(name);
  };
}

/** The option request of a selector of the form, if it registered one. */
export function getOptionsFetcher(form: object, name: string): OptionsFetcher | undefined {
  return fetchers.get(form)?.get(name);
}
