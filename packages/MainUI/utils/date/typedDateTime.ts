import { autocompleteDate } from "@/utils/dateAutocomplete";
import {
  formatBrowserDate,
  formatWithInstallationPattern,
  getLocaleDatePlaceholder,
} from "@workspaceui/componentlibrary/src/utils/dateFormatter";

const TIME_TEXT = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

const pad = (n: number) => String(n).padStart(2, "0");

/** Time typed as `HH:mm` or `HH:mm:ss` (24 hours), or null when it is not a time. */
export const parseTypedTime = (text: string): { hours: number; minutes: number; seconds: number } | null => {
  const match = TIME_TEXT.exec(text.trim());
  if (!match) return null;
  const [hours, minutes, seconds] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return { hours, minutes, seconds };
};

/**
 * Date and time typed in a date-time field, in the order of the installation's pattern (`30-09-2025 14:30:00`). The
 * time may be left out (it is then 00:00:00) and the date may be short (`30`, `30-09`), as in the date field.
 */
export const parseTypedDateTime = (text: string): Date | null => {
  const [datePart, timePart, ...rest] = text.trim().split(/\s+/);
  if (!datePart || rest.length > 0) return null;
  const date = autocompleteDate(datePart, getLocaleDatePlaceholder());
  if (!date) return null;
  const time = timePart === undefined ? { hours: 0, minutes: 0, seconds: 0 } : parseTypedTime(timePart);
  if (!time) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.hours, time.minutes, time.seconds);
};

/** A date and time as the field shows it: the installation's pattern, or the browser's order without a pattern. */
export const formatDateTimeText = (date: Date): string =>
  formatWithInstallationPattern(date, true) ??
  `${formatBrowserDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

/** `HH:mm:ss` of a time. */
export const formatTimeText = (hours: number, minutes: number, seconds: number): string =>
  `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

/** The value of a `datetime-local` input (`2025-09-30T14:30:00`) for a date, in the local time zone. */
export const toDatetimeLocalValue = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}:${pad(date.getSeconds())}`;
