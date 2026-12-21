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

import type { KeyboardEvent } from "react";

/** An open list keeps the key: there Enter takes the highlighted option. */
const isListOpen = (field: HTMLInputElement) => field.getAttribute("aria-expanded") === "true";

/**
 * Key handler of a group of selects that applies their values with Enter, as the submit button does.
 *
 * A key held down counts once, so the Enter that opened the menu or took an option does not apply it too.
 *
 * @param onSubmit applies the values; undefined while there is nothing to apply
 */
export const submitWithEnter = (onSubmit?: () => void) => (event: KeyboardEvent) => {
  const { key, repeat, target } = event;
  if (!onSubmit || key !== "Enter" || repeat) return;
  if (!(target instanceof HTMLInputElement) || isListOpen(target)) return;
  event.preventDefault();
  onSubmit();
};
