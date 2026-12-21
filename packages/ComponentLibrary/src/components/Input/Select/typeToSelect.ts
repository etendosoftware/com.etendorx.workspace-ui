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

import type { Option } from "./types";

/** Whether the text is one letter, pressed once or several times in a row. */
const isOneRepeatedLetter = (text: string): boolean => new Set(text).size === 1;

/**
 * Finds the option a typed text selects, as a classic select does (SmartClient `SelectItem.moveToChar`): a letter
 * goes to the next option that starts with it, after the current one and starting again from the top, so pressing
 * it again moves through them. Several letters go to the first option that starts with that text, and the current
 * one is kept while it still matches. Upper and lower case are the same.
 *
 * @param options the options, in the order they are listed
 * @param currentId id of the selected option, if any
 * @param typedText the letters typed
 * @returns the option to select, or `undefined` when no other option matches
 */
export function findTypedOption(
  options: readonly Option[],
  currentId: string | undefined,
  typedText: string
): Option | undefined {
  const text = typedText.toLowerCase();
  const currentIndex = options.findIndex((option) => option.id === currentId);
  const next = options.slice(currentIndex + 1);
  const previous = options.slice(0, Math.max(currentIndex, 0));
  const current = options.slice(Math.max(currentIndex, 0), currentIndex + 1);

  if (isOneRepeatedLetter(text)) {
    return [...next, ...previous].find((option) => option.title.toLowerCase().startsWith(text[0]));
  }
  return [...current, ...options].find((option) => option.title.toLowerCase().startsWith(text));
}
