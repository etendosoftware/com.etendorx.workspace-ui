/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may not use this file except in compliance with the License at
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
import React, { useEffect, useRef, useState } from "react";
import { FieldType } from "@workspaceui/api-client/src/api/types";
import { getRegionalDecimalSeparator, getRegionalLocale } from "@/utils/regionalFormat";
import { evaluateMathExpression, isMathExpression } from "@/utils/form/mathExpression";
import { isSameNumericValue } from "@/utils/form/numericValue";
import type { CellEditorProps } from "../types/inlineEditing";
import { useKeyboardNavigation } from "../utils/keyboardNavigation";
import { rejectsNegativeValues } from "../utils/validationUtils";

/** Decimal separator of the regional settings of the browser, the same rule the form view's numeric fields use. */
export const getDecimalSeparator = (): string => getRegionalDecimalSeparator();

/**
 * A quantity as the cell shows it once edited: the decimal symbol of the regional settings (the one the user types
 * and the cell parses back) and up to 3 decimals, as the quantities of Classic.
 */
export const formatQuantityForInput = (value: number): string =>
  new Intl.NumberFormat(getRegionalLocale(), {
    useGrouping: false,
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(value);

/**
 * Turns what the user typed into a dot-decimal string: with a "," separator "1.234,5" is 1234.5,
 * otherwise "," groups thousands and is dropped.
 */
export const normalizeNumericInput = (input: string, decimalSeparator: string): string =>
  decimalSeparator === "," ? input.replace(/\./g, "").replace(",", ".") : input.replace(/,/g, "");

/** Reference id of the Integer columns. */
const INTEGER_REFERENCE = "11";

/** What the user typed so far is the start of a number, not a number yet: "-", "." or "-.". */
export const isIncompleteNumber = (input: string): boolean => /^-?\.?$/.test(input.trim()) && input.trim() !== "";

/** Keys accepted while the cell holds an arithmetic expression (`=2*5`). */
const EXPRESSION_KEY = /^[\d.,+\-*/()=\s]$/;

/**
 * Format a number value for the HTML input element
 */
export const formatNumberForInput = (numValue: unknown): string => {
  if (numValue === null || numValue === undefined || numValue === "") {
    return "";
  }

  // Convert to number if it's a string
  const num = typeof numValue === "string" ? Number.parseFloat(numValue) : Number(numValue);

  if (Number.isNaN(num)) {
    return "";
  }

  // Return as string for input display, with the decimal symbol the user types and the cell parses back: a "22.77"
  // shown to a user whose symbol is "," would be read as 2277
  return String(num).replace(".", getDecimalSeparator());
};

/**
 * Number input editor for numeric/quantity fields
 * Handles number validation, formatting, decimal places, and numeric constraints
 * Memoized for performance optimization
 */
const NumericCellEditorComponent: React.FC<CellEditorProps> = ({
  value,
  onChange,
  onBlur,
  field,
  hasError,
  disabled,
  rowId,
  columnId,
  keyboardNavigationManager,
  shouldAutoFocus = false,
}) => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  // Seeded with the value: the cell that is auto-focused on mount (the first editable column) skips the
  // sync effect below because it is already focused, so an empty seed left it blank (the Line No. default).
  const [localValue, setLocalValue] = useState<string>(() => formatNumberForInput(value));
  const [validationError, setValidationError] = useState<string>("");
  // The last value this editor handed to its row. While the input has the focus, the same value coming
  // back is the echo of the user's own typing and must not be reformatted; any other value was set from
  // outside (a callout) and must be shown.
  const lastEmittedRef = useRef<number | null | undefined>(undefined);
  const emitChange = (next: number | null) => {
    lastEmittedRef.current = next;
    onChange(next);
  };
  const decimalSeparator = getDecimalSeparator();

  // Keyboard navigation hook
  const { handleKeyDown: handleNavigationKeyDown, setFocused } = useKeyboardNavigation(
    rowId || "",
    columnId || "",
    keyboardNavigationManager
  );

  // Determine if this is a quantity field (might have different formatting rules)
  const isQuantity = field.type === FieldType.QUANTITY;
  // Integer columns (reference 11) never accept decimals, as in Classic.
  const isInteger = (field as { column?: { reference?: string } }).column?.reference === INTEGER_REFERENCE;

  // Auto-focus only when shouldAutoFocus is true, and only once: `setFocused` is a new function on every render, so
  // without the flag this effect ran again after each keystroke and selected the whole text, and each digit typed
  // replaced the previous one ("45" ended up as "5")
  const hasInitialFocus = useRef(false);
  useEffect(() => {
    if (inputRef.current && !disabled && shouldAutoFocus && !hasInitialFocus.current) {
      hasInitialFocus.current = true;
      inputRef.current.focus();
      // Select all text for easy replacement
      inputRef.current.select();
      // Register this cell as focused
      setFocused();
    }
  }, [shouldAutoFocus, disabled, setFocused]);

  // Sync prop `value` → `localValue`, except for the echo of what the user is typing.
  // The input is uncontrolled-during-editing on purpose: `parseInputValue`
  // returns the parsed number on every keystroke, and the formatter
  // (`formatNumberForInput`) would round-trip intermediate states like "01"
  // back to "1" mid-typing, stomping the user's input. So, while the input has the focus,
  // only a value other than the one this editor emitted is applied: a callout that fills in
  // the cell (the line amount after a price change) while the focus has already moved here
  // must show its value, or the cell keeps a stale number the row then saves.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of the value syncs the input
  useEffect(() => {
    const isEditing = typeof document !== "undefined" && document.activeElement === inputRef.current;
    if (isEditing && lastEmittedRef.current !== undefined && isSameNumericValue(value, lastEmittedRef.current)) {
      return;
    }
    if (isEditing && lastEmittedRef.current === undefined) {
      // Focused without having typed anything: nothing of the user's to protect, but the mount value is
      // already shown, so only a different value needs to replace it
      if (formatNumberForInput(value) === localValue) return;
    }
    setLocalValue(formatNumberForInput(value));
  }, [value]);

  /**
   * Parse and validate input value
   */
  const parseInputValue = (inputValue: string): number | null => {
    if (!inputValue.trim()) {
      setValidationError("");
      return null;
    }

    // Remove any non-numeric characters except decimal point and minus sign
    const cleanValue = normalizeNumericInput(inputValue, decimalSeparator).replace(/[^0-9.-]/g, "");

    // Check for valid number format
    const numberRegex = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
    if (!numberRegex.test(cleanValue)) {
      setValidationError("Invalid number format");
      return null;
    }

    const num = Number.parseFloat(cleanValue);

    if (Number.isNaN(num)) {
      setValidationError("Invalid number");
      return null;
    }

    // Additional validation for quantity fields
    if (rejectsNegativeValues(field) && num < 0) {
      setValidationError("Quantity cannot be negative");
      return null;
    }

    // Check for reasonable number ranges
    if (Math.abs(num) > Number.MAX_SAFE_INTEGER) {
      setValidationError("Number is too large");
      return null;
    }

    if (isInteger && !Number.isInteger(num)) {
      setValidationError("Enter a whole number");
      return null;
    }

    // Clear any previous validation errors
    setValidationError("");
    return num;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setLocalValue(newValue);

    // "=2*5" is evaluated when the cell is left, not on every keystroke.
    if (isMathExpression(newValue)) {
      setValidationError("");
      return;
    }

    // "-" or "." starts a number: it is neither an error nor a value until more is typed (or the cell is left).
    if (isIncompleteNumber(normalizeNumericInput(newValue, decimalSeparator))) {
      setValidationError("");
      return;
    }

    const parsedValue = parseInputValue(newValue);
    emitChange(parsedValue);
  };

  const handleBlur = () => {
    if (isMathExpression(localValue)) {
      const result = evaluateMathExpression(localValue, decimalSeparator);
      const parsed = result === null ? null : parseInputValue(String(result));
      if (parsed === null) {
        // Keep the text so it can be corrected; an integer column rejects a result with decimals.
        setValidationError((current) => current || "Invalid expression");
      } else {
        setLocalValue(formatNumberForInput(parsed));
        emitChange(parsed);
      }
      onBlur();
      return;
    }
    // A number left unfinished ("-") is not a number.
    if (isIncompleteNumber(normalizeNumericInput(localValue, decimalSeparator))) {
      setValidationError("Invalid number format");
      onBlur();
      return;
    }
    // Format the number on blur for better display
    if (localValue && !validationError) {
      const num = Number.parseFloat(normalizeNumericInput(localValue, decimalSeparator));
      if (!Number.isNaN(num)) {
        // Format with appropriate decimal places
        setLocalValue(isQuantity ? formatQuantityForInput(num) : formatNumberForInput(num));
      }
    }
    onBlur();
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    // Select all so the next keystroke replaces the current value. The input is
    // `text-right` aligned and frequently mounted with a seeded default (e.g. 0
    // in GL Items P&E), so without this the cursor lands before the digits and
    // typing prepends instead of replacing (e.g. "0" + "1" → "01" → 10 after parse).
    e.target.select();
    // Register this cell as focused when it receives focus
    setFocused();
  };

  /**
   * Check if a key should be allowed in numeric input
   */
  const isKeyAllowed = (key: string, input?: HTMLInputElement | null): boolean => {
    const allowedKeys = ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Home", "End", "Tab"];
    // The typed key replaces the selection, so a fully selected text counts as empty.
    const replacesAll = !!input && input.selectionStart === 0 && input.selectionEnd === localValue.length;
    const isEmpty = localValue.length === 0 || replacesAll;
    const isNumericKey = /^\d$/.test(key);
    const isDecimalPoint = !isInteger && key === "." && (!localValue.includes(".") || replacesAll);
    const isMinusSign = key === "-" && isEmpty;
    const startsExpression = key === "=" && isEmpty;
    const isExpressionKey = isMathExpression(localValue) && EXPRESSION_KEY.test(key);

    return (
      allowedKeys.includes(key) || isNumericKey || isDecimalPoint || isMinusSign || startsExpression || isExpressionKey
    );
  };

  /**
   * Handle arrow key increment/decrement
   */
  const handleArrowKey = (e: React.KeyboardEvent<HTMLInputElement>, delta: number) => {
    if (!e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      incrementValue(delta);
    }
  };

  /**
   * Handle Enter key press
   */
  const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    inputRef.current?.blur();
  };

  /**
   * Handle Escape key press
   */
  const handleEscapeKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    setLocalValue(formatNumberForInput(value));
    setValidationError("");
    inputRef.current?.blur();
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    // React clears currentTarget once the handler yields, so read the input before awaiting.
    const input = e.currentTarget;
    // First try keyboard navigation
    const navigationHandled = await handleNavigationKeyDown(e.nativeEvent);

    if (navigationHandled) {
      return;
    }

    // Handle local keyboard events if navigation didn't handle them
    switch (e.key) {
      case "Enter":
        handleEnterKey(e);
        break;
      case "Escape":
        handleEscapeKey(e);
        break;
      case "ArrowUp":
        handleArrowKey(e, 1);
        break;
      case "ArrowDown":
        handleArrowKey(e, -1);
        break;
      default:
        if (!isKeyAllowed(e.key, input)) {
          e.preventDefault();
        }
        break;
    }
  };

  /**
   * Increment or decrement the current value
   */
  const incrementValue = (delta: number) => {
    const currentNum = Number.parseFloat(normalizeNumericInput(localValue, decimalSeparator)) || 0;
    const newNum = currentNum + delta;

    // Apply the same validation as normal input
    const parsedValue = parseInputValue(String(newNum));
    if (parsedValue !== null) {
      setLocalValue(formatNumberForInput(newNum));
      emitChange(parsedValue);
    }
  };

  const hasValidationError = hasError || !!validationError;

  return (
    <div className="inline-edit-numeric-container">
      <input
        ref={inputRef}
        type="text" // Use text instead of number for better control
        inputMode="decimal" // Hint for mobile keyboards
        value={localValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        data-row-id={rowId}
        data-column-id={columnId}
        disabled={disabled}
        placeholder={isQuantity ? "0.00" : "0"}
        className={`
          inline-edit-numeric
          w-full
          px-2
          py-1
          border
          rounded
          text-sm
          text-right
          focus:outline-none
          focus:ring-2
          focus:ring-blue-500
          focus:border-transparent
          ${
            hasValidationError
              ? "border-red-500 bg-red-50 text-red-900 placeholder-red-400"
              : "border-gray-300 bg-white"
          }
          ${disabled ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "hover:border-gray-400"}
        `}
        title={hasValidationError ? validationError || t("table.cellEditor.hasValidationErrors") : field.name}
        aria-label={field.name}
        aria-invalid={hasValidationError}
        aria-describedby={hasValidationError ? `${field.name}-error` : undefined}
      />

      {/* Show validation error message */}
      {validationError && (
        <div id={`${field.name}-error`} className="inline-edit-error-message text-xs text-red-600 mt-1">
          {validationError}
        </div>
      )}
    </div>
  );
};

// Memoize the component for performance optimization
export const NumericCellEditor = React.memo(NumericCellEditorComponent, (prevProps, nextProps) => {
  return (
    prevProps.value === nextProps.value &&
    prevProps.hasError === nextProps.hasError &&
    prevProps.disabled === nextProps.disabled &&
    prevProps.rowId === nextProps.rowId &&
    prevProps.columnId === nextProps.columnId &&
    prevProps.field?.name === nextProps.field?.name &&
    prevProps.field?.type === nextProps.field?.type
  );
});

NumericCellEditor.displayName = "NumericCellEditor";

export default NumericCellEditor;
