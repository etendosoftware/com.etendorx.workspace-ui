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
import { useState, useEffect, useMemo, useRef } from "react";
import ClockIcon from "@workspaceui/componentlibrary/src/assets/icons/clock.svg";
import { getTimeFormatters } from "@/utils/date/utils";
import { getInputClassNames, getButtonClassNames, getLabelClassNames } from "@/utils/date/constants";
import { NOT_TABBABLE } from "@/utils/form/focus";
import { useTranslation } from "@/hooks/useTranslation";
import DateTimePicker from "@workspaceui/componentlibrary/src/components/DateTimePicker";
import { formatTimeText, parseTypedTime } from "@/utils/date/typedDateTime";

interface TimeSelectorProps {
  field: Field;
  isReadOnly?: boolean;
  label?: string;
  error?: boolean;
  helperText?: string;
  /** When true, the value is treated as an "Absolute Time": no timezone conversion. */
  absolute?: boolean;
}

export const TimeSelector = ({ field, isReadOnly, error, helperText, label, absolute = false }: TimeSelectorProps) => {
  const { t } = useTranslation();
  const { setValue, formState } = useFormContext();
  const [isFocused, setIsFocused] = useState(false);
  const fieldName = field.hqlName;
  const { toDisplay, toPayload } = useMemo(() => getTimeFormatters(absolute), [absolute]);

  // Watch value from form state to sync
  const formValue = useWatch({ name: fieldName });
  const [displayValue, setDisplayValue] = useState<string>("");

  const fieldError = formState.errors[fieldName];
  const hasError = error || !!fieldError;

  // Sync display value with form value (convert UTC to Local)
  useEffect(() => {
    if (!formValue) {
      setDisplayValue("");
      return;
    }

    setDisplayValue(toDisplay(String(formValue)));
  }, [formValue, toDisplay]);

  const inputRef = useRef<HTMLInputElement>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [invalidText, setInvalidText] = useState(false);
  const translate = t as (key: string) => string;

  // Writes a time ("HH:mm:ss", or "" to clear it) into the form
  const commitTime = (timeValue: string) => {
    setInvalidText(false);
    if (!timeValue) {
      setDisplayValue("");
      setValue(fieldName, null, { shouldDirty: true, shouldValidate: true });
      return;
    }
    setDisplayValue(timeValue);
    setValue(fieldName, toPayload(timeValue), { shouldDirty: true, shouldValidate: true });
  };

  const commitText = (text: string) => {
    if (!text.trim()) return commitTime("");
    const time = parseTypedTime(text);
    if (!time) {
      setInvalidText(true);
      return;
    }
    commitTime(formatTimeText(time.hours, time.minutes, time.seconds));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInvalidText(false);
    setDisplayValue(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      commitText(e.currentTarget.value);
    } else if (e.altKey && e.key === "ArrowDown" && !isReadOnly) {
      e.preventDefault();
      setIsPickerOpen(true);
    }
  };

  const handlePickerChange = (date: Date | null) => {
    commitTime(date ? formatTimeText(date.getHours(), date.getMinutes(), date.getSeconds()) : "");
  };

  const pickerValue = useMemo(() => {
    const time = parseTypedTime(displayValue);
    return time ? new Date(2000, 0, 1, time.hours, time.minutes, time.seconds) : null;
    // biome-ignore lint/correctness/useExhaustiveDependencies: read once each time the picker opens
  }, [isPickerOpen]);

  const inputClassNames = useMemo(
    () => getInputClassNames({ isFocused, isReadOnly, hasError }),
    [isFocused, isReadOnly, hasError]
  );

  const buttonClassNames = useMemo(() => getButtonClassNames({ isFocused }), [isFocused]);

  const labelClassNames = useMemo(() => getLabelClassNames({ isFocused, isReadOnly }), [isFocused, isReadOnly]);

  const handleIconClick = () => {
    if (!isReadOnly) setIsPickerOpen((open) => !open);
  };

  return (
    <div className="w-full font-['Inter'] font-medium">
      {label && (
        <label htmlFor={fieldName} className={labelClassNames}>
          {label}
          {field.isMandatory && <span className="text-error-main ml-1">*</span>}
        </label>
      )}
      <div className={`relative flex items-center w-full ${isReadOnly ? "pointer-events-none" : ""}`}>
        <input
          ref={inputRef}
          type="text"
          id={fieldName}
          value={displayValue}
          placeholder="hh:mm:ss"
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={(e) => {
            setIsFocused(false);
            if (!isReadOnly) commitText(e.currentTarget.value);
          }}
          aria-haspopup="dialog"
          readOnly={isReadOnly}
          disabled={isReadOnly}
          className={inputClassNames}
          aria-label={field.name}
          aria-invalid={hasError || invalidText}
        />

        <button
          type="button"
          onClick={handleIconClick}
          aria-label={`${t("common.openTimePicker")} (${field.name})`}
          className={buttonClassNames}
          disabled={isReadOnly}
          tabIndex={NOT_TABBABLE}>
          <ClockIcon fill="currentColor" className="h-5 w-5" data-testid={"ClockIcon__" + field.id} />
        </button>
        {isPickerOpen && (
          <DateTimePicker
            mode="time"
            value={pickerValue}
            anchorEl={inputRef.current}
            onChange={handlePickerChange}
            onClose={() => setIsPickerOpen(false)}
            t={translate}
            label={field.name}
            data-testid={"DateTimePicker__" + field.id}
          />
        )}
      </div>
      {invalidText && (
        <div className="h-0">
          <p role="alert" className="text-xs mt-1 text-red-500">
            {translate("datePicker.invalidTime")}
          </p>
        </div>
      )}
      {!invalidText && (helperText || fieldError?.message) && (
        <div className="h-0">
          <p className={`text-xs mt-1 ${hasError ? "text-red-500" : "text-baseline-60"}`}>
            {helperText || (fieldError?.message as string)}
          </p>
        </div>
      )}
    </div>
  );
};
