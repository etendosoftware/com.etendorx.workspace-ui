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

import {
  DATE_FILTER_MODE,
  type DateFilterSelection,
  buildDateFilterValue,
} from "@workspaceui/componentlibrary/src/components/RangeDateModal/dateFilterSelection";
import { parseOBDate } from "@workspaceui/componentlibrary/src/utils/dateFormatter";

/**
 * Seeds the column filter of a date column from a filter expression (e.g. the `_filterExpressions` a process
 * onLoad returns), with the value format of the date column filter: "YYYY-MM-DD" for one day,
 * "YYYY-MM-DD - " from a day and " - YYYY-MM-DD" up to a day. The criteria builder turns them into `equals`,
 * `greaterOrEqual` and `lessOrEqual`, as Classic `grid.setCriteria` does with the expression's operator.
 */

/** Date format of the record context (`getContextInfo`), the format Classic scripts read dates in. */
const CONTEXT_DATE_PATTERN = /^(\d{2})-(\d{2})-(\d{4})$/;

/** Builds the selection of each supported operator from the day of the expression. */
const SELECTION_BY_OPERATOR = new Map<string, (day: Date) => DateFilterSelection>([
  ["equals", (day) => ({ mode: DATE_FILTER_MODE.SINGLE, start: day, end: null })],
  ["greaterOrEqual", (day) => ({ mode: DATE_FILTER_MODE.RANGE, start: day, end: null })],
  ["lessOrEqual", (day) => ({ mode: DATE_FILTER_MODE.RANGE, start: null, end: day })],
]);

/** An expression without operator filters one day. */
const DEFAULT_OPERATOR = "equals";

/** Parses a "dd-MM-yyyy" context date, rejecting days that do not exist (e.g. 31-02-2026). */
const parseContextDate = (text: string): Date | null => {
  const match = CONTEXT_DATE_PATTERN.exec(text);
  if (!match) return null;
  const [day, month, year] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  const exists = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return exists ? date : null;
};

/**
 * Reads the day of a filter expression: a "dd-MM-yyyy" context date, an ISO date or date-time, or a Date. The
 * browser locale is never used, so "24-11-2026" is always the 24th of November.
 */
export const parseFilterSeedDate = (value: unknown): Date | null => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return parseContextDate(trimmed) ?? parseOBDate(trimmed);
  }
  return parseOBDate(value);
};

/**
 * Value seeded into a date column filter for an expression with `operator` and `value`, or `undefined` when the
 * operator is not supported or the value is not a date (the caller then keeps its default seed).
 */
export const toDateFilterSeedValue = (operator: unknown, value: unknown): string | undefined => {
  const buildSelection = SELECTION_BY_OPERATOR.get(String(operator ?? DEFAULT_OPERATOR));
  const day = parseFilterSeedDate(value);
  if (!buildSelection || !day) return undefined;
  return buildDateFilterValue(buildSelection(day));
};
