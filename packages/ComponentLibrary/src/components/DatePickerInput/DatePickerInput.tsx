import type React from "react";
import { useEffect, useRef, useState } from "react";
import CalendarIcon from "../../assets/icons/calendar.svg";
import { formatBrowserDate, getLocaleDatePlaceholder, parseLocaleDate, toISODate } from "../../utils/dateFormatter";
import DateTimePicker from "../DateTimePicker";

export interface DatePickerInputProps {
  /** ISO date (`2025-09-30`) or empty. */
  value: string;
  /** Called with the chosen ISO date, or an empty text when it is cleared. */
  onChange: (isoDate: string) => void;
  t: (key: string) => string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  label?: string;
  "data-testid"?: string;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

const fromIso = (iso: string): Date | null => {
  const match = ISO_DATE.exec(iso);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

/**
 * Text field for a date, typed in the pattern of the installation or chosen in the application's own calendar. The
 * month and day names of the calendar follow the language of the session; the value is always an ISO date.
 */
const DatePickerInput: React.FC<DatePickerInputProps> = ({
  value,
  onChange,
  t,
  disabled,
  className = "",
  placeholder,
  label,
  "data-testid": testId,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const isTypingRef = useRef(false);

  useEffect(() => {
    if (isTypingRef.current) return;
    const date = fromIso(value);
    setText(date ? formatBrowserDate(date) : "");
    setInvalid(false);
  }, [value]);

  const commit = (typed: string) => {
    isTypingRef.current = false;
    if (!typed.trim()) {
      setInvalid(false);
      onChange("");
      return;
    }
    const date = parseLocaleDate(typed);
    if (!date) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setText(formatBrowserDate(date));
    onChange(toISODate(date));
  };

  return (
    <div className="relative flex w-full items-center">
      <input
        ref={inputRef}
        type="text"
        value={text}
        disabled={disabled}
        data-testid={testId}
        aria-label={label}
        aria-invalid={invalid}
        aria-haspopup="dialog"
        placeholder={placeholder ?? getLocaleDatePlaceholder()}
        title={invalid ? t("dateModal.invalidDate") : undefined}
        onChange={(e) => {
          isTypingRef.current = true;
          setInvalid(false);
          setText(e.target.value);
        }}
        onBlur={(e) => {
          if (isTypingRef.current) commit(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.value);
          else if (e.altKey && e.key === "ArrowDown" && !disabled) {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        className={`${className} pr-8 ${invalid ? "border-red-500" : ""}`}
      />
      <button
        type="button"
        disabled={disabled}
        tabIndex={-1}
        aria-label={t("common.openDatePicker")}
        onClick={() => setIsOpen((open) => !open)}
        className="absolute right-2 flex items-center text-gray-500 hover:text-gray-700 disabled:opacity-50">
        <CalendarIcon fill="currentColor" className="h-4 w-4" />
      </button>
      {invalid && (
        <span role="alert" className="sr-only">
          {t("dateModal.invalidDate")}
        </span>
      )}
      {isOpen && (
        <DateTimePicker
          mode="date"
          value={fromIso(value)}
          anchorEl={inputRef.current}
          onChange={(date) => {
            isTypingRef.current = false;
            setInvalid(false);
            onChange(date ? toISODate(date) : "");
          }}
          onClose={() => setIsOpen(false)}
          t={t}
          label={label}
        />
      )}
    </div>
  );
};

export default DatePickerInput;
