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
import { useFormContext, useWatch } from "react-hook-form";
import { useCallback, useState, useMemo, useEffect, useRef } from "react";
import CalendarIcon from "../../../../../ComponentLibrary/src/assets/icons/calendar.svg";
import { getLocaleDatetimePlaceholder } from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import DateTimePicker from "@workspaceui/componentlibrary/src/components/DateTimePicker";
import { useTranslation } from "@/hooks/useTranslation";
import { formatDateTimeText, parseTypedDateTime, toDatetimeLocalValue } from "@/utils/date/typedDateTime";
import { NOT_TABBABLE } from "@/utils/form/focus";
import { fieldIconColor } from "@/utils/form/activeFieldColors";

interface DatetimeSelectorProps {
  field: Field;
  isReadOnly?: boolean;
  label?: string;
  error?: boolean;
  helperText?: string;
}

function convertCustomDateFormat(customDate: string): string {
  if (!customDate) return "";

  const customPattern = /^(\d{2})T([\d:\.]+)Z-(\d{2})-(\d{4})$/;
  const match = customDate.match(customPattern);

  if (!match) {
    return customDate;
  }

  const [, day, time, month, year] = match;

  return `${year}-${month}-${day}T${time}Z`;
}

function formatDateForInputSafe(value: string): string {
  if (!value) return "";

  const convertedValue = convertCustomDateFormat(value);

  const date = new Date(convertedValue);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

/** The Date a datetime-local value ("YYYY-MM-DDTHH:mm[:ss]") stands for, in the local time zone. */
function localDateFromInput(value: string): Date {
  const [datePart, timePart = ""] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hours = 0, minutes = 0, seconds = 0] = timePart.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes, seconds);
}

export const DatetimeSelector = ({ field, isReadOnly, error, helperText }: DatetimeSelectorProps) => {
  const { register, formState } = useFormContext();
  const [isFocused, setIsFocused] = useState(false);
  const [displayValue, setDisplayValue] = useState<string>("");
  const hiddenDatetimeInputRef = useRef<HTMLInputElement | null>(null);
  const value = useWatch({ name: field.hqlName });
  const fieldError = formState.errors[field.hqlName];
  const hasError = error || !!fieldError;

  // Separate register result to combine refs
  const { ref: registerRef, ...registerProps } = register(field.hqlName) as {
    ref: ((instance: HTMLInputElement | null) => void) | { current: HTMLInputElement | null };
    [key: string]: unknown;
  };

  // Combine our ref with react-hook-form's ref
  const handleDatetimeRef = useCallback(
    (node: HTMLInputElement | null) => {
      hiddenDatetimeInputRef.current = node;
      if (typeof registerRef === "function") {
        registerRef(node);
      } else if (registerRef && "current" in registerRef) {
        registerRef.current = node;
      }
    },
    [registerRef]
  );

  const datetimePlaceholder = useMemo(() => getLocaleDatetimePlaceholder(), []);

  const { t } = useTranslation();
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [invalidText, setInvalidText] = useState(false);
  const isTypingRef = useRef(false);
  const visibleInputRef = useRef<HTMLInputElement | null>(null);

  // The text follows the value of the form, written with the pattern of the installation
  const isoLocal = value ? formatDateForInputSafe(value) : "";
  useEffect(() => {
    if (isTypingRef.current) return;
    setDisplayValue(isoLocal ? formatDateTimeText(localDateFromInput(isoLocal)) : "");
    setInvalidText(false);
  }, [isoLocal]);

  // Writes a value into the input that holds it for the form, as if the user had changed it
  const setHiddenValue = useCallback((next: string) => {
    const input = hiddenDatetimeInputRef.current;
    if (!input || input.value === next) return;
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(input, next);
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, []);

  const commitText = useCallback(
    (text: string) => {
      isTypingRef.current = false;
      if (!text.trim()) {
        setInvalidText(false);
        setHiddenValue("");
        return;
      }
      const date = parseTypedDateTime(text);
      if (!date) {
        setInvalidText(true);
        return;
      }
      setInvalidText(false);
      setHiddenValue(toDatetimeLocalValue(date));
      setDisplayValue(formatDateTimeText(date));
    },
    [setHiddenValue]
  );

  const handlePickerChange = useCallback(
    (date: Date | null) => {
      isTypingRef.current = false;
      setInvalidText(false);
      setHiddenValue(date ? toDatetimeLocalValue(date) : "");
      setDisplayValue(date ? formatDateTimeText(date) : "");
    },
    [setHiddenValue]
  );

  const handlePickerClose = useCallback(() => setIsPickerOpen(false), []);

  const handleFocus = useCallback(() => setIsFocused(true), []);
  const handleBlur = useCallback(() => setIsFocused(false), []);

  const handleDisplayInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    isTypingRef.current = true;
    setInvalidText(false);
    setDisplayValue(e.target.value);
  }, []);

  const handleDisplayInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (isReadOnly) return;
      if (e.key === "Enter") {
        commitText(e.currentTarget.value);
      } else if (e.altKey && e.key === "ArrowDown") {
        e.preventDefault();
        setIsPickerOpen(true);
      }
    },
    [commitText, isReadOnly]
  );

  const getInputClass = useCallback(() => {
    const baseClass = `w-full pl-3 pr-3 rounded-t tracking-normal h-10.5 border-0 border-b-2 
        bg-(--color-transparent-neutral-5) border-(--color-transparent-neutral-30) 
        text-(--color-transparent-neutral-80) font-medium text-sm leading-5`;

    const focusClass =
      isFocused && !isReadOnly
        ? "border-(--ui-field-focus-border) text-(--ui-field-focus-fg) bg-(--ui-field-focus-bg)"
        : "";

    const hoverClass = !isReadOnly
      ? "hover:border-(--color-transparent-neutral-100) hover:bg-(--color-transparent-neutral-10)"
      : "";

    const readOnlyClass = isReadOnly
      ? "bg-transparent rounded-t-lg cursor-not-allowed border-b-2 border-dotted border-(--color-transparent-neutral-40) hover:border-dotted hover:border-(--color-transparent-neutral-70) hover:bg-transparent focus:border-dotted focus:border-(--color-transparent-neutral-70) focus:bg-transparent focus:text-(--color-transparent-neutral-80)"
      : "";

    const errorClass = hasError ? "border-error-main" : "";

    return `${baseClass} ${focusClass} ${hoverClass} ${readOnlyClass} ${errorClass} focus:outline-none transition-colors`;
  }, [hasError, isFocused, isReadOnly]);

  const renderHelperText = useCallback(() => {
    const displayHelperText =
      helperText ||
      (invalidText ? (t as (key: string) => string)("dateModal.invalidDate") : undefined) ||
      (fieldError?.message as string);
    if (!displayHelperText) return null;

    return (
      <div className="h-0">
        <p
          role={invalidText ? "alert" : undefined}
          className={`text-xs mt-1 ${hasError ? "text-red-500" : "text-baseline-60"}`}>
          {displayHelperText}
        </p>
      </div>
    );
  }, [hasError, helperText, fieldError, invalidText, t]);

  return (
    <div className="w-full font-['Inter'] font-medium">
      <div className={`relative flex items-center w-full ${isReadOnly ? "pointer-events-none" : ""}`}>
        {/* Visible text input: typed in the pattern of the installation, or chosen in the picker */}
        <input
          ref={visibleInputRef}
          type="text"
          id={field.hqlName}
          value={displayValue}
          readOnly={isReadOnly}
          // Disabled — not merely read-only — so the field leaves the tab
          // sequence, matching how Classic renders a read-only form item.
          disabled={isReadOnly}
          className={getInputClass()}
          onFocus={handleFocus}
          onBlur={(e) => {
            handleBlur();
            if (!isReadOnly && isTypingRef.current) commitText(e.currentTarget.value);
          }}
          onChange={handleDisplayInputChange}
          onKeyDown={handleDisplayInputKeyDown}
          aria-haspopup="dialog"
          aria-invalid={hasError || invalidText}
          aria-label={field.name}
          aria-required={field.isMandatory}
          aria-disabled={isReadOnly}
          aria-details={field.helpComment}
          placeholder={datetimePlaceholder}
        />
        {/* Hidden datetime-local input that holds the value for react-hook-form; never shown or reached by the user */}
        <input
          type="datetime-local"
          step="1"
          ref={handleDatetimeRef}
          {...registerProps}
          aria-hidden="true"
          className="sr-only"
          tabIndex={NOT_TABBABLE}
          readOnly={isReadOnly}
          disabled={isReadOnly}
          value={isoLocal}
        />
        <button
          type="button"
          onClick={() => setIsPickerOpen((open) => !open)}
          disabled={isReadOnly}
          tabIndex={NOT_TABBABLE}
          aria-label={`${(t as (key: string) => string)("common.openDatePicker")} (${field.name})`}
          className={`absolute right-3 top-1/2 transform -translate-y-1/2 p-1 z-10 flex items-center justify-center ${fieldIconColor(
            isFocused && !isReadOnly
          )}`}>
          <CalendarIcon fill={"currentColor"} className="h-5 w-5" data-testid={`CalendarIcon__${field.id}`} />
        </button>
        {isPickerOpen && (
          <DateTimePicker
            mode="datetime"
            value={isoLocal ? localDateFromInput(isoLocal) : null}
            anchorEl={visibleInputRef.current}
            onChange={handlePickerChange}
            onClose={handlePickerClose}
            t={t as (key: string) => string}
            label={field.name}
            data-testid={"DateTimePicker__" + field.id}
          />
        )}
      </div>
      {renderHelperText()}
    </div>
  );
};

export default DatetimeSelector;
