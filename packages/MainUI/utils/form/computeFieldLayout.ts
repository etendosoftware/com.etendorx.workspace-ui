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
import { FORM_GRID_COLUMNS, getFieldColspan } from "./fieldColspan";

export interface FieldLayoutEntry {
  colStart?: number;
}

interface FieldPlacement {
  /** Column where the field starts. */
  start: number;
  /** Whether the start must be set explicitly, because CSS auto-placement would not give it. */
  explicit: boolean;
}

const fitsInRow = (start: number, colspan: number): boolean => start + colspan - 1 <= FORM_GRID_COLUMNS;

/** Placement of a field that must start in an odd column. */
function placeInOddColumn(cursor: number, colspan: number): FieldPlacement {
  if (cursor % 2 === 1 && fitsInRow(cursor, colspan)) return { start: cursor, explicit: false };
  if (cursor % 2 === 0 && fitsInRow(3, colspan)) return { start: 3, explicit: true };
  return { start: 1, explicit: true };
}

function placeField(field: Field, cursor: number, colspan: number): FieldPlacement {
  if (field.startnewline) return { start: 1, explicit: true };
  if (field.startinoddcolumn) return placeInOddColumn(cursor, colspan);
  return { start: fitsInRow(cursor, colspan) ? cursor : 1, explicit: false };
}

/**
 * Computes explicit CSS grid column-start values for fields that require
 * positional overrides (startnewline, startinoddcolumn).
 *
 * Returns a Map<fieldId, FieldLayoutEntry>. Only fields that need an explicit
 * colStart are included — absent entries mean CSS auto-placement applies.
 *
 * A field that does not fit in the rest of the row goes to the next one, as the CSS auto-placement does,
 * and a wide field that must start in an odd column never starts where it would overflow the grid.
 *
 * Known limitation: cursor wrap is a heuristic, it does not know about row spans.
 */
export function computeFieldLayout(fields: Field[]): Map<string, FieldLayoutEntry> {
  const result = new Map<string, FieldLayoutEntry>();
  let cursor = 1;

  for (const field of fields) {
    const colspan = getFieldColspan(field);
    const { start, explicit } = placeField(field, cursor, colspan);
    if (explicit) result.set(field.id, { colStart: start });

    cursor = start + colspan;
    if (cursor > FORM_GRID_COLUMNS) cursor = 1;
  }

  return result;
}
