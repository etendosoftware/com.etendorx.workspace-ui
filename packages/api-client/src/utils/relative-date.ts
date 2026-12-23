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
 * Relative dates of the date column filter, with the same options as Classic: "Today", "7 days ago", "2 months
 * from now"... A relative date is kept as a short mark inside the filter value (`@today`, `@-7d`, `@+2m`) and is
 * turned into a day only when the criteria are built, so a saved view always follows the current day.
 */

export type RelativeFixedOption =
  | "today"
  | "yesterday"
  | "tomorrow"
  | "lastWeekDay"
  | "nextWeekDay"
  | "lastMonthDay"
  | "nextMonthDay";

export type RelativeQuantityOption =
  | "daysAgo"
  | "weeksAgo"
  | "monthsAgo"
  | "quartersAgo"
  | "yearsAgo"
  | "daysFromNow"
  | "weeksFromNow"
  | "monthsFromNow"
  | "quartersFromNow"
  | "yearsFromNow";

export type RelativeOption = RelativeFixedOption | RelativeQuantityOption;

/** A relative date: the option chosen and, for the options with "N", the quantity. */
export interface RelativeDate {
  option: RelativeOption;
  quantity?: number;
}

export const MIN_RELATIVE_QUANTITY = 0;
export const MAX_RELATIVE_QUANTITY = 1000;

/** The options in the order Classic lists them: the fixed ones, then the ones with a quantity. */
export const RELATIVE_OPTIONS: readonly { id: RelativeOption; needsQuantity: boolean }[] = [
  { id: "today", needsQuantity: false },
  { id: "yesterday", needsQuantity: false },
  { id: "tomorrow", needsQuantity: false },
  { id: "lastWeekDay", needsQuantity: false },
  { id: "nextWeekDay", needsQuantity: false },
  { id: "lastMonthDay", needsQuantity: false },
  { id: "nextMonthDay", needsQuantity: false },
  { id: "daysAgo", needsQuantity: true },
  { id: "weeksAgo", needsQuantity: true },
  { id: "monthsAgo", needsQuantity: true },
  { id: "quartersAgo", needsQuantity: true },
  { id: "yearsAgo", needsQuantity: true },
  { id: "daysFromNow", needsQuantity: true },
  { id: "weeksFromNow", needsQuantity: true },
  { id: "monthsFromNow", needsQuantity: true },
  { id: "quartersFromNow", needsQuantity: true },
  { id: "yearsFromNow", needsQuantity: true },
];

const FIXED_MARKS: Record<RelativeFixedOption, string> = {
  today: "@today",
  yesterday: "@yesterday",
  tomorrow: "@tomorrow",
  lastWeekDay: "@lastweek",
  nextWeekDay: "@nextweek",
  lastMonthDay: "@lastmonth",
  nextMonthDay: "@nextmonth",
};

const UNIT_LETTERS = { day: "d", week: "w", month: "m", quarter: "q", year: "y" } as const;
type RelativeUnit = keyof typeof UNIT_LETTERS;

const QUANTITY_OPTIONS: Record<RelativeQuantityOption, { unit: RelativeUnit; sign: "-" | "+" }> = {
  daysAgo: { unit: "day", sign: "-" },
  weeksAgo: { unit: "week", sign: "-" },
  monthsAgo: { unit: "month", sign: "-" },
  quartersAgo: { unit: "quarter", sign: "-" },
  yearsAgo: { unit: "year", sign: "-" },
  daysFromNow: { unit: "day", sign: "+" },
  weeksFromNow: { unit: "week", sign: "+" },
  monthsFromNow: { unit: "month", sign: "+" },
  quartersFromNow: { unit: "quarter", sign: "+" },
  yearsFromNow: { unit: "year", sign: "+" },
};

const FIXED_BY_MARK = new Map<string, RelativeFixedOption>(
  (Object.entries(FIXED_MARKS) as [RelativeFixedOption, string][]).map(([option, mark]) => [mark, option])
);

const OPTION_BY_SIGN_AND_UNIT = new Map<string, RelativeQuantityOption>(
  (Object.entries(QUANTITY_OPTIONS) as [RelativeQuantityOption, { unit: RelativeUnit; sign: string }][]).map(
    ([option, { unit, sign }]) => [`${sign}${UNIT_LETTERS[unit]}`, option]
  )
);

const QUANTITY_MARK = /^@([-+])(\d{1,4})([dwmqy])$/;

/** Every relative mark inside a filter value; the end keeps it from matching the start of a longer word. */
const ANY_MARK =
  /@(?:today|yesterday|tomorrow|lastweek|nextweek|lastmonth|nextmonth|[-+]\d{1,4}[dwmqy])(?![A-Za-z0-9])/g;

export const isFixedOption = (option: RelativeOption): option is RelativeFixedOption => option in FIXED_MARKS;

export const optionNeedsQuantity = (option: RelativeOption): boolean => !isFixedOption(option);

/** A quantity is a whole number from 0 to 1000. */
export const isValidRelativeQuantity = (quantity: unknown): quantity is number =>
  typeof quantity === "number" &&
  Number.isInteger(quantity) &&
  quantity >= MIN_RELATIVE_QUANTITY &&
  quantity <= MAX_RELATIVE_QUANTITY;

/** The mark kept in the filter value, or null when the relative date is not complete (an option with no valid N). */
export const formatRelativeMark = (relative: RelativeDate): string | null => {
  if (isFixedOption(relative.option)) return FIXED_MARKS[relative.option];
  if (!isValidRelativeQuantity(relative.quantity)) return null;
  const { unit, sign } = QUANTITY_OPTIONS[relative.option];
  return `@${sign}${relative.quantity}${UNIT_LETTERS[unit]}`;
};

/** Reads a mark (`@today`, `@-7d`) back into a relative date; null when the text is not a mark. */
export const parseRelativeMark = (text: string): RelativeDate | null => {
  const mark = text.trim();
  const fixed = FIXED_BY_MARK.get(mark);
  if (fixed) return { option: fixed };

  const match = QUANTITY_MARK.exec(mark);
  if (!match) return null;
  const option = OPTION_BY_SIGN_AND_UNIT.get(`${match[1]}${match[3]}`);
  const quantity = Number(match[2]);
  return option && isValidRelativeQuantity(quantity) ? { option, quantity } : null;
};

const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const daysInMonth = (year: number, month: number): number => new Date(year, month + 1, 0).getDate();

/** Moves a day by whole months keeping the day of the month, or the last day of a shorter month. */
const addMonths = (date: Date, months: number): Date => {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const day = Math.min(date.getDate(), daysInMonth(target.getFullYear(), target.getMonth()));
  return new Date(target.getFullYear(), target.getMonth(), day);
};

const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

const resolveFixed = (option: RelativeFixedOption, today: Date): Date => {
  switch (option) {
    case "today":
      return today;
    case "yesterday":
      return addDays(today, -1);
    case "tomorrow":
      return addDays(today, 1);
    case "lastWeekDay":
      return addDays(today, -7);
    case "nextWeekDay":
      return addDays(today, 7);
    case "lastMonthDay":
      return addMonths(today, -1);
    case "nextMonthDay":
      return addMonths(today, 1);
  }
};

const resolveOffset = (unit: RelativeUnit, amount: number, today: Date): Date => {
  switch (unit) {
    case "day":
      return addDays(today, amount);
    case "week":
      return addDays(today, amount * 7);
    case "month":
      return addMonths(today, amount);
    case "quarter":
      return addMonths(today, amount * 3);
    case "year":
      return addMonths(today, amount * 12);
  }
};

/** The day a relative date points to, as seen from `now`. Null when an option with "N" has no valid quantity. */
export const resolveRelativeDate = (relative: RelativeDate, now: Date = new Date()): Date | null => {
  const today = startOfDay(now);
  if (isFixedOption(relative.option)) return resolveFixed(relative.option, today);
  if (!isValidRelativeQuantity(relative.quantity)) return null;
  const { unit, sign } = QUANTITY_OPTIONS[relative.option];
  return resolveOffset(unit, sign === "-" ? -relative.quantity : relative.quantity, today);
};

const pad = (n: number): string => String(n).padStart(2, "0");

const toIsoDay = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** True when a filter value has a relative date in it. */
export const hasRelativeMark = (value: string): boolean => {
  ANY_MARK.lastIndex = 0;
  return ANY_MARK.test(value);
};

/**
 * Replaces every relative mark of a filter value by the day it points to (`@-7d - @today` becomes
 * `2026-12-09 - 2026-12-16`). The criteria of the grid are built from the result, so they always follow the
 * current day. A value with no mark is returned as it is.
 */
export const resolveRelativeMarks = (value: string, now: Date = new Date()): string =>
  value.replace(ANY_MARK, (mark) => {
    const relative = parseRelativeMark(mark);
    const day = relative ? resolveRelativeDate(relative, now) : null;
    return day ? toIsoDay(day) : mark;
  });
