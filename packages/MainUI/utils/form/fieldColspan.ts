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

import type { Field } from "@workspaceui/api-client/src/api/types";
import { FIELD_REFERENCE_CODES } from "./constants";

/** Columns of the form grid. */
export const FORM_GRID_COLUMNS = 3;

/** Classic gives two columns to a field whose displayed length is greater than this. */
export const WIDE_FIELD_MIN_DISPLAYED_LENGTH = 60;

/** Columns taken by a wide field: Classic uses 2 of its 4, the form here has 3, so 2 is the closest to half. */
export const WIDE_FIELD_COLSPAN = 2;

const WIDE_REFERENCES: ReadonlySet<string> = new Set([
  FIELD_REFERENCE_CODES.TEXT_LONG.id,
  FIELD_REFERENCE_CODES.MEMO.id,
  FIELD_REFERENCE_CODES.RICH_TEXT.id,
]);

/**
 * Number of grid columns a field takes in the form, like Classic does:
 * - an explicit column span of the field always wins;
 * - long text, memo and rich text fields take two columns;
 * - any other field whose displayed length is greater than 60 takes two columns;
 * - the rest take one.
 */
export function getFieldColspan(field: Pick<Field, "obuiappColspan" | "displayedLength" | "column">): number {
  const explicit = field.obuiappColspan;
  if (explicit != null) return Math.min(Math.max(explicit, 1), FORM_GRID_COLUMNS);

  const reference = field.column?.reference;
  if (reference && WIDE_REFERENCES.has(reference)) return WIDE_FIELD_COLSPAN;
  if ((field.displayedLength ?? 0) > WIDE_FIELD_MIN_DISPLAYED_LENGTH) return WIDE_FIELD_COLSPAN;

  return 1;
}
