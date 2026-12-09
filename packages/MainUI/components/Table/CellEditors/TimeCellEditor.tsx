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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const timeValue = e.target.value;
    setDisplayValue(timeValue);

    if (!timeValue) {
      onChange(null);
      return;
    }

    onChange(toPayload(timeValue));
  };

  const handleBlur = (e: React.FocusEvent) => {
    // Only trigger blur if we are moving focus outside the container
    if (!containerRef.current?.contains(e.relatedTarget as Node)) {
      setIsFocused(false);
      onBlur();
    }
  };

  const handleIconClick = () => {
    if (!disabled && inputRef.current) {
      inputRef.current.showPicker();
      inputRef.current.focus();
    }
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
        type="time"
        step="1"
        value={displayValue}
        onChange={handleChange}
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
          className="absolute right-2 p-0.5 text-gray-500 hover:text-primary-main focus:outline-none flex items-center justify-center"
          tabIndex={-1}>
          <ClockIcon fill="currentColor" className="h-4 w-4" data-testid={"ClockIcon__" + field.id} />
        </button>
      )}
    </div>
  );
};
