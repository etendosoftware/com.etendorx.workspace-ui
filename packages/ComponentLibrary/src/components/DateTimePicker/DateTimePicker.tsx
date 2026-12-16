import type React from "react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ChevronLeftIcon from "../../assets/icons/chevron-left.svg";
import ChevronRightIcon from "../../assets/icons/chevron-right.svg";
import { getMonthNames, getSessionLocale, getWeekdayNames, toISODate } from "../../utils/dateFormatter";

export type DateTimePickerMode = "date" | "datetime" | "time";

export interface DateTimePickerProps {
  mode: DateTimePickerMode;
  /** Value the picker opens on; null opens on today (and on 00:00:00 for the time). */
  value: Date | null;
  /** Element the popup hangs from; the focus goes back to it when the popup closes. */
  anchorEl: HTMLElement | null;
  /** Called with the chosen value, or null when the user clears it. */
  onChange: (value: Date | null) => void;
  onClose: () => void;
  t: (key: string) => string;
  /** Smallest and largest year offered; defaults to 1900 and the current year plus 50. */
  minYear?: number;
  maxYear?: number;
  /** Label of the field, for the name of the dialog. */
  label?: string;
}

const POPUP_WIDTH = 296;
const GAP = 4;

const pad = (n: number) => String(n).padStart(2, "0");

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const TimeField = ({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) => (
  <input
    type="text"
    inputMode="numeric"
    aria-label={label}
    value={pad(value)}
    onFocus={(e) => e.currentTarget.select()}
    onChange={(e) => {
      // The value is shown padded ("01"): typing the next digit gives "014", so the last two digits are kept
      const digits = e.target.value.replace(/\D/g, "").slice(-2);
      onChange(clamp(Number(digits || 0), 0, max));
    }}
    onKeyDown={(e) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        onChange(value >= max ? 0 : value + 1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onChange(value <= 0 ? max : value - 1);
      }
    }}
    className="w-10 rounded border border-gray-300 px-1 py-1 text-center text-sm focus:border-blue-500 focus:outline-none"
  />
);

/**
 * Calendar and clock popup used by every date, date-time and time field. Month and day names follow the language of
 * the session, not the one of the browser; the order of the parts of a typed value is the business of the field.
 */
const DateTimePicker: React.FC<DateTimePickerProps> = ({
  mode,
  value,
  anchorEl,
  onChange,
  onClose,
  t,
  minYear = 1900,
  maxYear = new Date().getFullYear() + 50,
  label,
}) => {
  const titleId = useId();
  const popupRef = useRef<HTMLDivElement>(null);
  const showCalendar = mode !== "time";
  const showClock = mode !== "date";

  const initial = value ?? new Date();
  const [visibleMonth, setVisibleMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState<Date | null>(value);
  const [focusedDay, setFocusedDay] = useState<Date>(
    new Date(initial.getFullYear(), initial.getMonth(), initial.getDate())
  );
  const [hours, setHours] = useState(value ? value.getHours() : 0);
  const [minutes, setMinutes] = useState(value ? value.getMinutes() : 0);
  const [seconds, setSeconds] = useState(value ? value.getSeconds() : 0);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const locale = getSessionLocale();
  const monthNames = useMemo(() => getMonthNames("long"), [locale]);
  const weekdayNames = useMemo(() => getWeekdayNames("short"), [locale]);
  const weekdayLongNames = useMemo(() => getWeekdayNames("long"), [locale]);

  const years = useMemo(() => {
    const first = Math.min(minYear, visibleMonth.getFullYear());
    const last = Math.max(maxYear, visibleMonth.getFullYear());
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  }, [minYear, maxYear, visibleMonth]);

  const close = useCallback(() => {
    onClose();
    anchorEl?.focus?.();
  }, [onClose, anchorEl]);

  // Under the field, or above it when there is no room below
  useLayoutEffect(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const height = popupRef.current?.offsetHeight ?? 0;
    const left = clamp(rect.left, 8, Math.max(8, window.innerWidth - POPUP_WIDTH - 8));
    const below = rect.bottom + GAP;
    const top = below + height > window.innerHeight && rect.top - GAP - height > 0 ? rect.top - GAP - height : below;
    setPosition({ top, left });
  }, [anchorEl]);

  // The focus goes in when it opens
  useEffect(() => {
    const target = popupRef.current?.querySelector<HTMLElement>(
      showCalendar ? "button[data-focused-day='true']" : "input"
    );
    target?.focus();
  }, [showCalendar]);

  // A click outside closes it
  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (popupRef.current?.contains(target) || anchorEl?.contains(target)) return;
      onClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [anchorEl, onClose]);

  const buildValue = (day: Date | null): Date => {
    const base = day ?? new Date();
    return new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      showClock ? hours : 0,
      showClock ? minutes : 0,
      showClock ? seconds : 0
    );
  };

  const commit = (day: Date | null) => {
    onChange(buildValue(day));
    close();
  };

  const pickDay = (day: Date) => {
    setSelectedDay(day);
    setFocusedDay(day);
    // A date alone is done with the click; with a time it waits for OK
    if (mode === "date") commit(day);
  };

  const moveMonth = (delta: number) => {
    setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + delta, 1));
  };

  const moveFocus = (days: number) => {
    const next = new Date(focusedDay.getFullYear(), focusedDay.getMonth(), focusedDay.getDate() + days);
    setFocusedDay(next);
    setVisibleMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    requestAnimationFrame(() =>
      popupRef.current?.querySelector<HTMLElement>("button[data-focused-day='true']")?.focus()
    );
  };

  const handleGridKeyDown = (event: React.KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in steps) {
      event.preventDefault();
      moveFocus(steps[event.key]);
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      moveFocus(event.key === "PageUp" ? -30 : 30);
    }
  };

  const handlePopupKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      // The focus stays inside the popup
      const items = Array.from(
        popupRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]):not([tabindex='-1']), input, select") ??
          []
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const renderDays = () => {
    const year = visibleMonth.getFullYear();
    const month = visibleMonth.getMonth();
    const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    const cells: React.ReactNode[] = [];
    const total = Math.ceil((firstOffset + daysInMonth) / 7) * 7;
    const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "full" });

    for (let i = 0; i < total; i++) {
      const date = new Date(year, month, 1 - firstOffset + i);
      const outside = date.getMonth() !== month;
      const isSelected = selectedDay ? sameDay(date, selectedDay) : false;
      const isToday = sameDay(date, today);
      const isFocused = sameDay(date, focusedDay);
      cells.push(
        <button
          key={toISODate(date)}
          type="button"
          role="gridcell"
          tabIndex={isFocused ? 0 : -1}
          data-focused-day={isFocused}
          data-testid={`DateTimePicker__day-${toISODate(date)}`}
          aria-selected={isSelected}
          aria-current={isToday ? "date" : undefined}
          aria-label={formatter.format(date)}
          onClick={() => pickDay(date)}
          className={`h-8 w-8 rounded-full text-sm transition-colors ${
            isSelected
              ? "bg-blue-700 font-medium text-white hover:bg-blue-800"
              : outside
                ? "text-gray-400 hover:bg-gray-50"
                : "text-gray-700 hover:bg-gray-100"
          } ${isToday && !isSelected ? "ring-1 ring-blue-700 font-bold text-blue-700" : ""}`}>
          {date.getDate()}
        </button>
      );
    }
    return cells;
  };

  const title = t(
    mode === "date" ? "datePicker.dateDialog" : mode === "time" ? "datePicker.timeDialog" : "datePicker.dateTimeDialog"
  );

  return createPortal(
    // biome-ignore lint/a11y/noStaticElementInteractions: the keyboard handler keeps the focus inside the dialog
    <div
      ref={popupRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-testid="DateTimePicker"
      onKeyDown={handlePopupKeyDown}
      // A click on a button or the background must not take the focus away from the field that owns the popup
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) e.preventDefault();
      }}
      style={{ position: "fixed", top: position.top, left: position.left, width: POPUP_WIDTH }}
      className="z-[10001] rounded-lg border border-gray-200 bg-white p-3 shadow-xl">
      <span id={titleId} className="sr-only">
        {label ? `${title} (${label})` : title}
      </span>

      {showCalendar && (
        <>
          <div className="mb-2 flex items-center gap-1">
            <button
              type="button"
              aria-label={t("datePicker.previousMonth")}
              onClick={() => moveMonth(-1)}
              className="rounded-full p-1.5 hover:bg-gray-100">
              <ChevronLeftIcon height={16} width={16} />
            </button>
            <select
              aria-label={t("datePicker.month")}
              value={visibleMonth.getMonth()}
              onChange={(e) => setVisibleMonth(new Date(visibleMonth.getFullYear(), Number(e.target.value), 1))}
              className="min-w-0 flex-1 rounded border border-gray-200 bg-white px-1 py-1 text-sm">
              {monthNames.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label={t("datePicker.year")}
              value={visibleMonth.getFullYear()}
              onChange={(e) => setVisibleMonth(new Date(Number(e.target.value), visibleMonth.getMonth(), 1))}
              className="rounded border border-gray-200 bg-white px-1 py-1 text-sm">
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={t("datePicker.nextMonth")}
              onClick={() => moveMonth(1)}
              className="rounded-full p-1.5 hover:bg-gray-100">
              <ChevronRightIcon height={16} width={16} />
            </button>
          </div>
          <div
            role="grid"
            aria-label={`${monthNames[visibleMonth.getMonth()]} ${visibleMonth.getFullYear()}`}
            onKeyDown={handleGridKeyDown}>
            <div role="row" className="mb-1 grid grid-cols-7 text-center text-xs font-semibold text-gray-500">
              {weekdayNames.map((name, index) => (
                <span
                  key={name}
                  role="columnheader"
                  title={weekdayLongNames[index]}
                  aria-label={weekdayLongNames[index]}>
                  {name.slice(0, 2)}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 justify-items-center gap-y-0.5">{renderDays()}</div>
          </div>
        </>
      )}

      {showClock && (
        <div
          className={`flex items-center justify-center gap-1 ${showCalendar ? "mt-3 border-t border-gray-100 pt-3" : ""}`}>
          <TimeField label={t("datePicker.hours")} value={hours} max={23} onChange={setHours} />
          <span aria-hidden="true">:</span>
          <TimeField label={t("datePicker.minutes")} value={minutes} max={59} onChange={setMinutes} />
          <span aria-hidden="true">:</span>
          <TimeField label={t("datePicker.seconds")} value={seconds} max={59} onChange={setSeconds} />
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 text-sm">
        <button
          type="button"
          onClick={() => {
            onChange(null);
            close();
          }}
          className="rounded px-2 py-1 text-gray-600 hover:bg-gray-100">
          {t("datePicker.clear")}
        </button>
        <div className="flex gap-1">
          {mode === "time" ? (
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setHours(now.getHours());
                setMinutes(now.getMinutes());
                setSeconds(now.getSeconds());
              }}
              className="rounded px-2 py-1 text-blue-700 hover:bg-blue-50">
              {t("datePicker.now")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const today = new Date();
                if (mode === "date") {
                  commit(today);
                } else {
                  setSelectedDay(today);
                  setFocusedDay(today);
                  setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                }
              }}
              className="rounded px-2 py-1 text-blue-700 hover:bg-blue-50">
              {t("datePicker.today")}
            </button>
          )}
          {mode !== "date" && (
            <button
              type="button"
              onClick={() => commit(selectedDay)}
              className="rounded bg-blue-700 px-3 py-1 text-white hover:bg-blue-800">
              {t("datePicker.ok")}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DateTimePicker;
