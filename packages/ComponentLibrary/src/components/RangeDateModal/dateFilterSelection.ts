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
  formatRelativeMark,
  parseRelativeMark,
  type RelativeDate,
  resolveRelativeDate,
} from "@workspaceui/api-client/src/utils/relative-date";
import { formatBrowserDate, parseLocaleDate, toISODate } from "../../utils/dateFormatter";

/** How the dates of a date filter are chosen: one day, or a range that may be open at either end. */
export const DATE_FILTER_MODE = {
  SINGLE: "single",
  RANGE: "range",
} as const;

export type DateFilterMode = (typeof DATE_FILTER_MODE)[keyof typeof DATE_FILTER_MODE];

/**
 * The dates chosen in a date filter. In single mode only `start` is used. An end can be a fixed day or a relative
 * date ("Today", "7 days ago"): then `startRelative` / `endRelative` is set and the date is the day it points to
 * now, which the window shows and the calendar marks. The filter keeps the relative date, not that day.
 */
export interface DateFilterSelection {
  mode: DateFilterMode;
  start: Date | null;
  end: Date | null;
  startRelative?: RelativeDate | null;
  endRelative?: RelativeDate | null;
}

/** One end of a date filter: a fixed day, or a relative date with the day it points to. */
export interface DateFilterEdgeValue {
  date: Date | null;
  relative: RelativeDate | null;
}

export type DateTranslateFn = (key: string) => string;

/**
 * Separator between both ends of a range filter value ("2026-10-01 - 2026-10-31", "2026-10-01 - ",
 * " - 2026-10-31"). The grid criteria builder (`LegacyColumnFilterUtils`) splits on it.
 */
export const DATE_RANGE_SEPARATOR = " - ";

const RANGE_SEPARATOR_MARK = DATE_RANGE_SEPARATOR.trimEnd();
const ISO_FILTER_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const createEmptySelection = (mode: DateFilterMode): DateFilterSelection => ({ mode, start: null, end: null });

const EMPTY_EDGE: DateFilterEdgeValue = { date: null, relative: null };

/** The selection with the relative dates given, and with none of those fields when an end has no relative date. */
export const withRelatives = (
  selection: DateFilterSelection,
  startRelative?: RelativeDate | null,
  endRelative?: RelativeDate | null
): DateFilterSelection => {
  const { startRelative: _start, endRelative: _end, ...rest } = selection;
  return { ...rest, ...(startRelative ? { startRelative } : {}), ...(endRelative ? { endRelative } : {}) };
};

/** What is kept in the filter value for one end: the mark of a relative date, or the ISO day. Empty for no end. */
const edgeToValue = (date: Date | null, relative?: RelativeDate | null): string => {
  if (relative) return formatRelativeMark(relative) ?? "";
  return date ? toISODate(date) : "";
};

/**
 * Builds the filter value sent for a date column: "YYYY-MM-DD" for one day (the backend filters the whole
 * day, also in date-time columns), or a range with an optional end on each side. A relative end is kept as its
 * mark (`@today`, `@-7d`), so a saved view follows the current day. Empty when nothing is chosen.
 */
export const buildDateFilterValue = ({ mode, start, end, startRelative, endRelative }: DateFilterSelection): string => {
  const startValue = edgeToValue(start, startRelative);
  if (mode === DATE_FILTER_MODE.SINGLE) return startValue;
  const endValue = edgeToValue(end, endRelative);
  if (!startValue && !endValue) return "";
  return `${startValue}${DATE_RANGE_SEPARATOR}${endValue}`;
};

/**
 * Parses one end of a stored filter value: "" is an open end, a mark is a relative date (with the day it points to
 * now) and anything else must be an ISO date. Undefined when the text is none of them.
 */
const parseFilterEnd = (text: string, now: Date): DateFilterEdgeValue | undefined => {
  if (!text) return EMPTY_EDGE;
  const relative = parseRelativeMark(text);
  if (relative) return { date: resolveRelativeDate(relative, now), relative };
  if (!ISO_FILTER_DATE_PATTERN.test(text)) return undefined;
  const date = parseLocaleDate(text);
  return date ? { date, relative: null } : undefined;
};

const parseRangeFilterValue = (value: string, now: Date): DateFilterSelection | null => {
  const separatorIndex = value.indexOf(RANGE_SEPARATOR_MARK);
  if (separatorIndex === -1) return null;

  const start = parseFilterEnd(value.substring(0, separatorIndex).trim(), now);
  const end = parseFilterEnd(value.substring(separatorIndex + RANGE_SEPARATOR_MARK.length).trim(), now);
  if (!start || !end || (!start.date && !end.date)) return null;

  return withRelatives(
    { mode: DATE_FILTER_MODE.RANGE, start: start.date, end: end.date },
    start.relative,
    end.relative
  );
};

/**
 * Reads a stored filter value back into a selection. Returns null when the value is not one built by
 * `buildDateFilterValue` (e.g. an expression typed in the column filter such as ">=01/10/2026").
 */
export const parseDateFilterValue = (value: string | undefined, now: Date = new Date()): DateFilterSelection | null => {
  if (!value) return null;

  // The untrimmed value is kept for ranges: " - 2026-10-31" needs its leading space to find the separator
  const trimmed = value.trim();
  const single = parseFilterEnd(trimmed, now);
  if (single?.date) {
    return withRelatives({ mode: DATE_FILTER_MODE.SINGLE, start: single.date, end: null }, single.relative);
  }

  return parseRangeFilterValue(value, now);
};

/**
 * Text of a relative date in the language of the user ("7 days ago", "Today"). The text of each option is
 * `dateModal.relative.<option>`, and the ones with a quantity carry `{count}`, which `count` replaces.
 */
export const formatRelativeLabel = (relative: RelativeDate, t: DateTranslateFn, count?: string): string => {
  const text = t(`dateModal.relative.${relative.option}`);
  if (!text.includes("{count}")) return text;
  return text.replace("{count}", count ?? String(relative.quantity ?? "N"));
};

/**
 * Text that says what a selection filters: the day ("13/10/2026"), the range ("01/10/2026 - 31/10/2026"),
 * or an open range ("From 01/10/2026", "To 31/10/2026"). Empty when nothing is chosen.
 */
export const formatDateFilterLabel = (
  { mode, start, end, startRelative, endRelative }: DateFilterSelection,
  t: DateTranslateFn
): string => {
  const edgeText = (date: Date | null, relative?: RelativeDate | null) =>
    relative ? formatRelativeLabel(relative, t) : formatBrowserDate(date);
  if (mode === DATE_FILTER_MODE.SINGLE) return start ? edgeText(start, startRelative) : "";
  if (start && end) return `${edgeText(start, startRelative)}${DATE_RANGE_SEPARATOR}${edgeText(end, endRelative)}`;
  if (start) return `${t("dateModal.from")} ${edgeText(start, startRelative)}`;
  if (end) return `${t("dateModal.to")} ${edgeText(end, endRelative)}`;
  return "";
};

/** Swaps both ends of a range, with their relative dates, when the end is before the start. */
export const orderRange = (selection: DateFilterSelection): DateFilterSelection => {
  const { start, end } = selection;
  if (start && end && end < start) {
    return withRelatives({ ...selection, start: end, end: start }, selection.endRelative, selection.startRelative);
  }
  return selection;
};

/**
 * Applies a day picked in the calendar. Single mode takes the day; range mode sets the start, then the end,
 * and starts a new range on the next pick, as the calendar always did.
 */
export const applyDayToSelection = (selection: DateFilterSelection, day: Date): DateFilterSelection => {
  const { mode, start, end } = selection;
  if (mode === DATE_FILTER_MODE.SINGLE || !start || end) return { mode, start: day, end: null };
  return orderRange(withRelatives({ mode, start, end: day }, selection.startRelative));
};

/** Changes the mode keeping the start; the end only exists in range mode. */
export const changeSelectionMode = (selection: DateFilterSelection, mode: DateFilterMode): DateFilterSelection => {
  const isRange = mode === DATE_FILTER_MODE.RANGE;
  return withRelatives(
    { mode, start: selection.start, end: isRange ? selection.end : null },
    selection.startRelative,
    isRange ? selection.endRelative : null
  );
};

/** True when a relative date still lacks its quantity or has one outside 0 to 1000: it cannot be applied. */
export const isRelativeIncomplete = (relative?: RelativeDate | null): boolean =>
  Boolean(relative) && formatRelativeMark(relative as RelativeDate) === null;

/** Sets or clears the relative date of one end. The end shows the day it points to now, empty while incomplete. */
export const applyRelativeToSelection = (
  selection: DateFilterSelection,
  edge: "start" | "end",
  relative: RelativeDate | null,
  now: Date = new Date()
): DateFilterSelection => {
  const date = relative ? resolveRelativeDate(relative, now) : null;
  const isStart = edge === "start";
  const next = withRelatives(
    { ...selection, [edge]: date },
    isStart ? relative : selection.startRelative,
    isStart ? selection.endRelative : relative
  );
  return orderRange(next);
};
