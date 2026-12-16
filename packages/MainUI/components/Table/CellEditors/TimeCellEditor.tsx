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

import { useTranslation } from "@/hooks/useTranslation";
import type React from "react";
import { useRef, useState, useEffect, useMemo } from "react";
import type { CellEditorProps } from "../types/inlineEditing";
import ClockIcon from "@workspaceui/componentlibrary/src/assets/icons/clock.svg";
import { getTimeFormatters } from "@/utils/date/utils";
import DateTimePicker from "@workspaceui/componentlibrary/src/components/DateTimePicker";
import { formatTimeText, parseTypedTime } from "@/utils/date/typedDateTime";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";

export const TimeCellEditor: React.FC<CellEditorProps> = ({
  value,
  onChange,
  onBlur,
  disabled,
  hasError,
  shouldAutoFocus,
  field,
}) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [displayValue, setDisplayValue] = useState<string>("");
  const [isFocused, setIsFocused] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [invalidText, setInvalidText] = useState(false);
  const isTypingRef = useRef(false);

  // Absolute Time skips the UTC round-trip; detect it from the field reference.
  const absolute = field?.column?.reference === FIELD_REFERENCE_CODES.ABSOLUTE_TIME.id;
  const { toDisplay, toPayload } = useMemo(() => getTimeFormatters(absolute), [absolute]);

  // Initialize display value from prop value
  useEffect(() => {
    if (!value) {
      setDisplayValue("");
      return;
    }

    setDisplayValue(toDisplay(String(value)));
  }, [value, toDisplay]);

  // Focus handling
  useEffect(() => {
    if (shouldAutoFocus && inputRef.current && !disabled) {
      inputRef.current.focus();
      setIsFocused(true);
    }
  }, [shouldAutoFocus, disabled]);

  const commitTime = (timeValue: string) => {
    isTypingRef.current = false;
    setInvalidText(false);
    setDisplayValue(timeValue);
    onChange(timeValue ? toPayload(timeValue) : null);
  };

  // What was typed is the time ("HH:mm" or "HH:mm:ss"), or an error message of the application
  // Returns false when the text is not a time: the row must not be saved with the previous value
  const commitText = (text: string): boolean => {
    if (!text.trim()) {
      commitTime("");
      return true;
    }
    const time = parseTypedTime(text);
    if (!time) {
      setInvalidText(true);
      return false;
    }
    commitTime(formatTimeText(time.hours, time.minutes, time.seconds));
    return true;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    isTypingRef.current = true;
    setInvalidText(false);
    setDisplayValue(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.altKey && e.key === "ArrowDown" && !disabled) {
      e.preventDefault();
      setIsPickerOpen(true);
    } else if (e.key === "Enter" && isTypingRef.current && !commitText(e.currentTarget.value)) {
      // The error stays on the cell and the row is not saved
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleBlur = (e: React.FocusEvent) => {
    // The focus goes to the picker: the cell is still being edited
    if ((e.relatedTarget as HTMLElement | null)?.closest?.("[data-testid='DateTimePicker']")) return;
    // Only trigger blur if we are moving focus outside the container
    if (!containerRef.current?.contains(e.relatedTarget as Node)) {
      if (isTypingRef.current) commitText(inputRef.current?.value ?? "");
      setIsFocused(false);
      onBlur();
    }
  };

  const handleIconClick = () => {
    if (!disabled) setIsPickerOpen((open) => !open);
  };

  const handlePickerChange = (date: Date | null) =>
    commitTime(date ? formatTimeText(date.getHours(), date.getMinutes(), date.getSeconds()) : "");

  const pickerValue = (): Date | null => {
    const time = parseTypedTime(displayValue);
    return time ? new Date(2000, 0, 1, time.hours, time.minutes, time.seconds) : null;
  };

  const inputClassNames = `
    w-full h-full px-2 py-1 text-sm bg-transparent border-none outline-none 
    ${disabled ? "cursor-not-allowed text-gray-400" : "text-gray-900"}
    font-medium font-['Inter']
    [&::-webkit-calendar-picker-indicator]:hidden
    [&::-moz-calendar-picker-indicator]:hidden
  `;

  return (
    <div
      ref={containerRef}
      className={`
        relative w-full h-full flex items-center bg-white border border-transparent rounded
        ${isFocused ? "ring-2 ring-primary-main ring-inset" : ""}
        ${hasError ? "bg-red-50" : ""}
      `}>
      <input
        ref={inputRef}
        type="text"
        placeholder="hh:mm:ss"
        value={displayValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        aria-haspopup="dialog"
        aria-invalid={hasError || invalidText}
        title={invalidText ? (t("datePicker.invalidTime") as string) : undefined}
        onFocus={() => setIsFocused(true)}
        onBlur={handleBlur}
        disabled={disabled}
        readOnly={disabled}
        className={inputClassNames}
        aria-label={field?.name || t("table.cellEditor.timeInput")}
      />
      {!disabled && (
        <button
          type="button"
          onClick={handleIconClick}
          aria-label={t("common.openTimePicker")}
          className="absolute right-2 p-0.5 text-gray-500 hover:text-primary-main focus:outline-none flex items-center justify-center"
          tabIndex={-1}>
          <ClockIcon fill="currentColor" className="h-4 w-4" data-testid={"ClockIcon__" + field.id} />
        </button>
      )}
      {isPickerOpen && (
        <DateTimePicker
          mode="time"
          value={pickerValue()}
          anchorEl={inputRef.current}
          onChange={handlePickerChange}
          onClose={() => setIsPickerOpen(false)}
          t={t as (key: string) => string}
          label={field?.name}
          data-testid={"DateTimePicker__" + field.id}
        />
      )}
    </div>
  );
};
