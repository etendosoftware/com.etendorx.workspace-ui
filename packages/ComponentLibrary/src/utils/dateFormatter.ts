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

/**
 * Parses a date value from the Etendo Classic backend format
 * Supports both plain dates (yyyy-MM-dd) and ISO 8601 datetime format (2025-10-06T10:20:00-03:00)
 *
 * @param value - The date string to parse
 * @returns A Date object or null if the value is invalid
 */
const getStringValue = (value: unknown): string | null => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  return null;
};

const parsePlainDate = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
};

const parseISODate = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) return null;
  try {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
};

const parseGeneralDate = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    // Sanity check: year should be between 1900 and 2200
    if (date.getFullYear() < 1900 || date.getFullYear() > 2200) return null;
    return date;
  } catch {
    return null;
  }
};

export const parseOBDate = (value: unknown): Date | null => {
  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const stringValue = getStringValue(value);
  if (!stringValue) return null;

  return parsePlainDate(stringValue) || parseISODate(stringValue) || parseGeneralDate(stringValue);
};

/**
 * Date patterns of the installation (`dateFormat.java` and `dateTimeFormat.java` of Classic, Java notation such as
 * `dd-MM-yyyy` and `dd-MM-yyyy HH:mm:ss`). When the server sent them they decide how a date is shown, typed and
 * hinted, as in Classic; without them the regional settings of the browser apply.
 */
const installationPatterns: { date?: string; dateTime?: string } = {};

/** Keeps the date patterns of the installation; a blank or missing one is forgotten, so the browser's apply. */
export const setInstallationDatePatterns = (patterns?: { date?: string | null; dateTime?: string | null } | null) => {
  installationPatterns.date = patterns?.date?.trim() || undefined;
  installationPatterns.dateTime = patterns?.dateTime?.trim() || undefined;
};

/** Language of the session in BCP 47 form (`es-ES`); empty until the session has one, so the browser's applies. */
let sessionLocale: string | undefined;

/**
 * Keeps the language of the session (`es_ES`, `en-US`). The names of months and days in the pickers follow it, not
 * the language of the browser.
 */
export const setSessionLocale = (language?: string | null) => {
  sessionLocale = language?.trim().replace("_", "-") || undefined;
};

export const getSessionLocale = (): string | undefined => sessionLocale;

const safeLocale = (): string | undefined => {
  try {
    if (sessionLocale) Intl.DateTimeFormat.supportedLocalesOf(sessionLocale);
    return sessionLocale;
  } catch {
    return undefined;
  }
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The 12 month names in the language of the session, January first. */
export const getMonthNames = (style: "long" | "short" = "long"): string[] => {
  const formatter = new Intl.DateTimeFormat(safeLocale(), { month: style });
  return Array.from({ length: 12 }, (_, i) => capitalize(formatter.format(new Date(2000, i, 1)).replace(".", "")));
};

/** The 7 day names in the language of the session, Monday first (the calendars of the application start on Monday). */
export const getWeekdayNames = (style: "long" | "short" | "narrow" = "short"): string[] => {
  const formatter = new Intl.DateTimeFormat(safeLocale(), { weekday: style });
  // 1 January 2024 is a Monday
  return Array.from({ length: 7 }, (_, i) => capitalize(formatter.format(new Date(2024, 0, 1 + i)).replace(".", "")));
};

const PATTERN_TOKEN = /yyyy|yy|MM|dd|HH|hh|mm|ss/g;

const applyPattern = (date: Date, pattern: string): string => {
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  const hours12 = date.getHours() % 12 || 12;
  const values: Record<string, string> = {
    yyyy: pad(date.getFullYear(), 4),
    yy: pad(date.getFullYear() % 100),
    MM: pad(date.getMonth() + 1),
    dd: pad(date.getDate()),
    HH: pad(date.getHours()),
    hh: pad(hours12),
    mm: pad(date.getMinutes()),
    ss: pad(date.getSeconds()),
  };
  return pattern.replace(PATTERN_TOKEN, (token) => values[token]);
};

const getInstallationPattern = (includeTime: boolean): string | undefined =>
  includeTime ? installationPatterns.dateTime : installationPatterns.date;

/** A date as the installation's pattern writes it, or null when the installation sent none. */
export const formatWithInstallationPattern = (date: Date, includeTime = false): string | null => {
  const pattern = getInstallationPattern(includeTime);
  return pattern ? applyPattern(date, pattern) : null;
};

// Building an Intl.DateTimeFormat costs far more than formatting with it, and grids format every date cell
// on every render: build each browser-locale formatter once.
const browserFormatters: { date?: Intl.DateTimeFormat; dateTime?: Intl.DateTimeFormat } = {};

const getBrowserFormatter = (includeTime: boolean): Intl.DateTimeFormat => {
  const key = includeTime ? "dateTime" : "date";
  let formatter = browserFormatters[key];
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
    if (includeTime) {
      options.hour = "2-digit";
      options.minute = "2-digit";
      options.second = "2-digit";
    }
    formatter = new Intl.DateTimeFormat(undefined, options);
    browserFormatters[key] = formatter;
  }
  return formatter;
};

/**
 * Formats a Date object using the browser's locale
 * Follows the regional settings of the browser. Etendo Classic differs: it takes the date format from the installation
 * (`dateFormat.java` in `Openbravo.properties`), the same for every user.
 * Uses the locale-specific separator (e.g., "-" for Argentina, "." for Germany, "/" for USA)
 *
 * @param date - The Date object to format
 * @returns Formatted date string with locale-specific separator (e.g., "06-10-2025" or "06.10.2025")
 */
export const formatBrowserDate = (date: Date | null): string => {
  if (!date || Number.isNaN(date.getTime())) return "";

  try {
    const pattern = getInstallationPattern(false);
    return pattern ? applyPattern(date, pattern) : getBrowserFormatter(false).format(date);
  } catch {
    return "";
  }
};

/**
 * Formats a datetime value using the browser's locale
 * Supports both date and time display
 * Uses the locale-specific separator (e.g., "-" for Argentina, "." for Germany, "/" for USA)
 *
 * @param date - The Date object to format
 * @param includeTime - Whether to include time in the output (default: false)
 * @returns Formatted date/datetime string with locale-specific separator and optional time (e.g., "06-10-2025 10:20:00" or "06.10.2025 10:20:00")
 */
export const formatBrowserDateTime = (date: Date | null, includeTime = false): string => {
  if (!date || Number.isNaN(date.getTime())) return "";

  try {
    const pattern = getInstallationPattern(includeTime);
    return pattern ? applyPattern(date, pattern) : getBrowserFormatter(includeTime).format(date);
  } catch {
    return "";
  }
};

/**
 * Combines parsing and formatting in a single function
 * This is the main function to use for displaying dates in tables
 *
 * @param value - The raw date value from the backend
 * @param includeTime - Whether to include time in the output (default: false)
 * @returns Formatted date string ready for display
 */
export const formatClassicDate = (value: unknown, includeTime = false): string => {
  const date = parseOBDate(value);
  return includeTime ? formatBrowserDateTime(date, true) : formatBrowserDate(date);
};

/**
 * Checks if a value looks like a date (used for automatic detection)
 *
 * @param value - The value to check
 * @returns True if the value appears to be a date
 */
export const isDateLike = (value: unknown): boolean => {
  if (!value) return false;

  const stringValue = String(value);

  // Plain date format (yyyy-MM-dd)
  if (/^\d{4}-\d{2}-\d{2}$/.test(stringValue)) return true;

  // ISO datetime format (2025-10-06T10:20:00-03:00)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(stringValue)) return true;

  return false;
};

/**
 * List of common audit date column names that should always be formatted
 */
export const AUDIT_DATE_FIELD_NAMES = [
  "creationDate",
  "updated",
  "recordTime",
  "modifiedDate",
  "lastModifiedDate",
  "createdOn",
  "updatedOn",
];

/**
 * Checks if a column name is a known date field
 *
 * @param columnName - The column name to check
 * @returns True if the column is a known date field
 */
export const isKnownDateField = (columnName: string): boolean => {
  return (
    AUDIT_DATE_FIELD_NAMES.includes(columnName) ||
    columnName.toLowerCase().includes("date") ||
    columnName.toLowerCase().includes("time")
  );
};

/** The hint shown in a date field: the Java pattern with lower case letters, `dd-MM-yyyy HH:mm:ss` → `dd-mm-yyyy hh:mm:ss`. */
const toPlaceholder = (pattern: string): string => pattern.replace(/M/g, "m").replace(/H/g, "h");

/**
 * Generates a date format placeholder based on the browser's locale
 * For example: "dd.mm.yyyy" for Germany, "dd/mm/yyyy" for Spain, etc.
 */
export const getLocaleDatePlaceholder = (): string => {
  const installation = installationPatterns.date;
  if (installation) return toPlaceholder(installation);
  try {
    // Use a sample date (1st of February, 2034) to determine the format
    const sampleDate = new Date(2034, 1, 1); // Month is 0-indexed
    const formatted = new Intl.DateTimeFormat(undefined, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(sampleDate);

    // Replace actual numbers with pattern characters to show the format
    // "01.02.2034" -> "dd.mm.yyyy"
    const placeholder = formatted
      .replace(/\b01\b/g, "dd")
      .replace(/\b02\b/g, "mm")
      .replace(/2034/g, "yyyy");

    return placeholder;
  } catch {
    return "dd.mm.yyyy"; // Fallback
  }
};

/**
 * Generates a datetime format placeholder based on the browser's locale
 * For example: "dd.mm.yyyy hh:mm:ss" for Germany, "dd/mm/yyyy hh:mm:ss" for Spain, etc.
 */
export const getLocaleDatetimePlaceholder = (): string => {
  const installation = installationPatterns.dateTime;
  if (installation) return toPlaceholder(installation);
  try {
    // Use a sample date (1st of February, 2034 at 15:30:45)
    const sampleDate = new Date(2034, 1, 1, 15, 30, 45);
    const dateFormatted = new Intl.DateTimeFormat(undefined, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(sampleDate);

    const timeFormatted = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(sampleDate);

    // Replace actual numbers with pattern characters
    const datePlaceholder = dateFormatted
      .replace(/\b01\b/g, "dd")
      .replace(/\b02\b/g, "mm")
      .replace(/2034/g, "yyyy");

    const timePlaceholder = timeFormatted.replace(/15/g, "hh").replace(/30/g, "mm").replace(/45/g, "ss");

    return `${datePlaceholder} ${timePlaceholder}`;
  } catch {
    return "dd.mm.yyyy hh:mm:ss"; // Fallback
  }
};

/** Order of the day, month and year parts in a date typed or shown in the browser's locale. */
export type DateOrder = "dmy" | "mdy" | "ymd";

const DEFAULT_DATE_ORDER: DateOrder = "dmy";
const DATE_PART_LETTERS: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = { day: "d", month: "m", year: "y" };
const ORDER_SAMPLE_DATE = new Date(2034, 1, 1);
// Anchored and bounded: one to four digits per part, any of the separators "-", "." or "/".
const TYPED_DATE_PATTERN = /^(\d{1,4})[-./](\d{1,4})[-./](\d{1,4})$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_DIGITS = 4;
const MAX_DAY_MONTH_DIGITS = 2;

/**
 * Returns the order of the date parts in the browser's locale, the same one used by `formatBrowserDate`.
 * Falls back to day-month-year when the locale cannot be read.
 */
export const getLocaleDateOrder = (): DateOrder => {
  const installation = installationPatterns.date;
  if (installation) {
    const order = [...installation.replace(/[^dMy]/g, "")]
      .filter((letter, index, letters) => letters.indexOf(letter) === index)
      .join("")
      .toLowerCase();
    if (order === "dmy" || order === "mdy" || order === "ymd") return order;
  }
  try {
    const order = getBrowserFormatter(false)
      .formatToParts(ORDER_SAMPLE_DATE)
      .map((part) => DATE_PART_LETTERS[part.type] ?? "")
      .join("");
    if (order === "mdy" || order === "ymd") return order;
  } catch {
    // Use the default order below
  }
  return DEFAULT_DATE_ORDER;
};

interface TypedDateParts {
  year: string;
  month: string;
  day: string;
}

const arrangeDateParts = ([first, second, third]: string[], order: DateOrder): TypedDateParts => {
  if (order === "ymd") return { year: first, month: second, day: third };
  if (order === "mdy") return { year: third, month: first, day: second };
  return { year: third, month: second, day: first };
};

const hasValidPartLengths = ({ year, month, day }: TypedDateParts): boolean =>
  year.length === YEAR_DIGITS && month.length <= MAX_DAY_MONTH_DIGITS && day.length <= MAX_DAY_MONTH_DIGITS;

/** Builds a local date, or null when the parts do not form a real date (e.g. February 31st). */
const buildExistingDate = (year: number, month: number, day: number): Date | null => {
  const date = new Date(year, month - 1, day);
  const isSameDate = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isSameDate ? date : null;
};

/**
 * Parses a date typed by the user in the browser's locale order (e.g. "13/10/2026" or "13-10-2026" in
 * Spain, "10/13/2026" in the US), or in ISO format ("2026-10-13"). Day and month may have one or two
 * digits and the year must have four. Returns null for text or for dates that do not exist.
 */
export const parseLocaleDate = (text: string): Date | null => {
  const value = text.trim();
  const match = TYPED_DATE_PATTERN.exec(value);
  if (!match) return null;

  const order = ISO_DATE_PATTERN.test(value) ? "ymd" : getLocaleDateOrder();
  const parts = arrangeDateParts(match.slice(1), order);
  if (!hasValidPartLengths(parts)) return null;

  return buildExistingDate(Number(parts.year), Number(parts.month), Number(parts.day));
};

/** Formats a date as YYYY-MM-DD using its local day, the format the backend expects in date filters. */
export const toISODate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
