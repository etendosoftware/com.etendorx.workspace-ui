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
import { forwardRef, useCallback, useRef, useState, useEffect, useMemo } from "react";
import CalendarIcon from "../../../../../../ComponentLibrary/src/assets/icons/calendar.svg";
import { formatClassicDate, getLocaleDatePlaceholder } from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import { autocompleteDate, toLocalIsoDate } from "@/utils/dateAutocomplete";
import { useTranslation } from "@/hooks/useTranslation";
import DateTimePicker from "@workspaceui/componentlibrary/src/components/DateTimePicker";
import { NOT_TABBABLE } from "@/utils/form/focus";
import {
  getInputClassNames,
  getButtonClassNames,
  getLabelClassNames,
  getHelperTextClassNames,
} from "@/utils/date/constants";

interface DateInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  isReadOnly?: boolean;
  error?: boolean;
  helperText?: string;
  field: Field;
  currentValue?: string;
}

export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(
  ({ name, label, isReadOnly, error, helperText, field, currentValue, ...props }, ref) => {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);
    const hiddenDateInputRef = useRef<HTMLInputElement | null>(null);
    // The text field the user sees: the picker hangs from it and gives the focus back to it
    const visibleInputRef = useRef<HTMLInputElement | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isFocused, setIsFocused] = useState(false);
    const [displayValue, setDisplayValue] = useState<string>("");
    const isTypingRef = useRef(false);
    const [invalidText, setInvalidText] = useState(false);

    const datePlaceholder = useMemo(() => getLocaleDatePlaceholder(), []);

    const labelClassNames = useMemo(() => getLabelClassNames({ isFocused, isReadOnly }), [isFocused, isReadOnly]);

    const inputClassNames = useMemo(
      () => getInputClassNames({ isFocused, isReadOnly, hasError: error || invalidText }),
      [error, invalidText, isFocused, isReadOnly]
    );

    const buttonClassNames = useMemo(() => getButtonClassNames({ isFocused }), [isFocused]);

    const [isPickerOpen, setIsPickerOpen] = useState(false);

    const handleCalendarClick = useCallback(() => {
      if (!isReadOnly) setIsPickerOpen((open) => !open);
    }, [isReadOnly]);

    const handlePickerClose = useCallback(() => setIsPickerOpen(false), []);

    const handleRef = useCallback(
      (node: HTMLInputElement | null) => {
        if (node) {
          (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = node;
        }

        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
        }
      },
      [ref]
    );

    const setNativeInputValue = useCallback((value: string) => {
      if (!hiddenDateInputRef.current) return;

      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      nativeInputValueSetter?.call(hiddenDateInputRef.current, value);

      const event = new Event("change", { bubbles: true });
      hiddenDateInputRef.current.dispatchEvent(event);
    }, []);

    const handleValidDateInput = useCallback(
      (isoDate: string) => {
        if (!hiddenDateInputRef.current) return;

        if (hiddenDateInputRef.current.value !== isoDate) {
          setNativeInputValue(isoDate);
        }

        setInvalidText(false);
        setDisplayValue(formatClassicDate(isoDate, false));
      },
      [setNativeInputValue]
    );

    const handleInvalidDateInput = useCallback(() => {
      setInvalidText(true);
      if (hiddenDateInputRef.current?.value) {
        setNativeInputValue("");
      }
    }, [setNativeInputValue]);

    const handleEmptyInput = useCallback(() => {
      if (hiddenDateInputRef.current?.value) {
        setNativeInputValue("");
      }
    }, [setNativeInputValue]);

    const handlePickerChange = useCallback(
      (date: Date | null) => {
        if (date) {
          handleValidDateInput(toLocalIsoDate(date));
        } else {
          setDisplayValue("");
          handleEmptyInput();
        }
      },
      [handleValidDateInput, handleEmptyInput]
    );

    // Alt+Down opens the calendar from the text field, as the browser's own control does
    const handleDisplayInputKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.altKey && e.key === "ArrowDown" && !isReadOnly) {
          e.preventDefault();
          setIsPickerOpen(true);
        }
      },
      [isReadOnly]
    );

    const handleBlur = useCallback(
      (e: React.FocusEvent<HTMLInputElement>) => {
        const relatedTarget = e.relatedTarget as HTMLElement;
        if (!containerRef.current?.contains(relatedTarget)) {
          setIsFocused(false);
        }

        if (!isReadOnly && displayValue) {
          const date = autocompleteDate(displayValue, datePlaceholder);
          if (date) {
            const isoDate = toLocalIsoDate(date);
            handleValidDateInput(isoDate);
          } else {
            handleInvalidDateInput();
          }
        } else if (!displayValue) {
          handleEmptyInput();
        }

        props.onBlur?.(e);
      },
      [props, displayValue, isReadOnly, datePlaceholder, handleValidDateInput, handleInvalidDateInput, handleEmptyInput]
    );

    // Sync the hidden date input value with the display value
    useEffect(() => {
      // Use the explicitly passed currentValue if available, otherwise fallback to the native input value
      const isoValue = currentValue || hiddenDateInputRef.current?.value || "";

      if (isoValue && !isFocused) {
        setDisplayValue(formatClassicDate(isoValue, false));
      } else if (!isoValue && !isFocused) {
        setDisplayValue("");
      }
    }, [currentValue]);

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
          setIsFocused(false);
        }
      };

      document.addEventListener("mousedown", handleClickOutside);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }, []);

    const renderLabel = useCallback(() => {
      if (!label) return null;

      return (
        <label htmlFor={name} className={labelClassNames}>
          {label}
          {field.isMandatory && <span className="text-error-main ml-1">*</span>}
        </label>
      );
    }, [labelClassNames, label, name, field.isMandatory]);

    const renderHelperText = useCallback(() => {
      // A typed text that is not a date is reported by the application, in the language of the session
      const message = helperText || (invalidText ? (t as (key: string) => string)("dateModal.invalidDate") : "");
      if (!message) return null;

      return (
        <div className="h-0">
          <p
            role={invalidText ? "alert" : undefined}
            className={getHelperTextClassNames({ hasError: error || invalidText })}>
            {message}
          </p>
        </div>
      );
    }, [helperText, invalidText, error, t]);

    const handleDisplayInputFocus = useCallback(() => {
      setIsFocused(true);
    }, []);

    const handleDisplayInputChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value;
        setDisplayValue(newValue);
        setInvalidText(false);

        // Attempt to autocomplete the date as the user types
        const date = autocompleteDate(newValue, datePlaceholder);
        if (date) {
          // Check if the input has at least 3 parts (Day, Month, Year)
          // This prevents triggering on "1" (Day only) or "10/10" (Day/Month only)
          // which are valid via autocomplete but likely incomplete during typing.
          const parts = newValue.trim().split(/[\/\.\-]/);
          if (parts.length < 3) {
            return;
          }

          const isoDate = toLocalIsoDate(date);
          // If we have a valid date, update the hidden input
          // This will trigger handleHiddenDateChange -> props.onChange -> callout
          if (hiddenDateInputRef.current && hiddenDateInputRef.current.value !== isoDate) {
            isTypingRef.current = true;
            setNativeInputValue(isoDate);
            isTypingRef.current = false;
          }
        }
      },
      [datePlaceholder, setNativeInputValue]
    );

    const pickerValue = useMemo(() => {
      const iso = currentValue || hiddenDateInputRef.current?.value || "";
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
      return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
      // biome-ignore lint/correctness/useExhaustiveDependencies: recomputed each time the picker opens
    }, [currentValue, isPickerOpen]);

    const handleHiddenDateChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        props.onChange?.(e);
        if (!isTypingRef.current) {
          if (e.target.value) {
            setDisplayValue(formatClassicDate(e.target.value, false));
          } else {
            setDisplayValue("");
          }
        }
      },
      [props]
    );

    return (
      <div ref={containerRef} className="w-full font-['Inter'] font-medium">
        {renderLabel()}
        <div className={`relative flex items-center w-full ${isReadOnly ? "pointer-events-none" : ""}`}>
          {/* Visible text input showing formatted date */}
          <input
            ref={visibleInputRef}
            type="text"
            id={name}
            value={displayValue}
            readOnly={isReadOnly}
            // Disabled — not merely read-only — so the field leaves the tab
            // sequence, matching how Classic renders a read-only form item.
            disabled={isReadOnly}
            className={inputClassNames}
            onFocus={handleDisplayInputFocus}
            onBlur={handleBlur}
            onChange={handleDisplayInputChange}
            onKeyDown={handleDisplayInputKeyDown}
            aria-haspopup="dialog"
            aria-label={field.name}
            aria-readonly={isReadOnly || true}
            aria-required={field.isMandatory}
            aria-disabled={isReadOnly}
            aria-details={field.helpComment}
            placeholder={datePlaceholder}
          />
          {/* Hidden date input connected to react-hook-form: the visible text input above is the one assistive
              technology sees, so this one is hidden from it */}
          <input
            type="date"
            aria-hidden="true"
            {...props}
            ref={(node) => {
              hiddenDateInputRef.current = node;
              handleRef(node);
            }}
            name={name}
            onChange={handleHiddenDateChange}
            className="sr-only"
            tabIndex={NOT_TABBABLE}
            readOnly={isReadOnly}
            disabled={isReadOnly}
          />
          <button
            type="button"
            onClick={handleCalendarClick}
            aria-label={`${t("common.openDatePicker")} (${field.name})`}
            className={buttonClassNames}
            disabled={isReadOnly}
            tabIndex={NOT_TABBABLE}>
            <CalendarIcon fill={"currentColor"} className="h-5 w-5" data-testid="CalendarIcon__417e7f" />
          </button>
        </div>
        {isPickerOpen && (
          <DateTimePicker
            mode="date"
            value={pickerValue}
            anchorEl={visibleInputRef.current}
            onChange={handlePickerChange}
            onClose={handlePickerClose}
            t={t as (key: string) => string}
            label={field.name}
            data-testid={"DateTimePicker__" + field.id}
          />
        )}
        {renderHelperText()}
      </div>
    );
  }
);

DateInput.displayName = "DateInput";

export default DateInput;
