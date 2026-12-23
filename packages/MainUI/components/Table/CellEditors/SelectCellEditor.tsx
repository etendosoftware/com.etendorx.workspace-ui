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
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CellEditorProps } from "../types/inlineEditing";
import type { RefListField } from "@workspaceui/api-client/src/api/types";
import { useKeyboardNavigation } from "../utils/keyboardNavigation";
import { filterActiveListOptions, restrictListOptionsToEntries, type ListEntry } from "@/utils/form/listOptions";

/** Allowed values of the field for the edited row (`$_entries`), as the grid stores them on the field. */
const getFieldEntries = (field: CellEditorProps["field"]): ListEntry[] | undefined => {
  const record = field as unknown as Record<string, unknown>;
  const key = field.inputName || field.hqlName || field.columnName || field.name;
  const entries = record[`${key}$_entries`] ?? record[`${field.hqlName}$_entries`];
  return Array.isArray(entries) ? (entries as ListEntry[]) : undefined;
};

/**
 * Dropdown editor for list/select fields using refList data
 * Handles option loading, display, and value mapping between display and stored values
 * Memoized for performance optimization
 */
const SelectCellEditorComponent: React.FC<CellEditorProps> = ({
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
  loadOptions,
  showTooltip = true,
  // isLoadingOptions - not currently used, available for future enhancements
}) => {
  const { t } = useTranslation();
  const selectRef = useRef<HTMLSelectElement>(null);
  const [localValue, setLocalValue] = useState<string>(String(value || ""));
  const [dynamicOptions, setDynamicOptions] = useState<RefListField[]>([]);
  const [isLoadingDynamicOptions, setIsLoadingDynamicOptions] = useState(false);

  // Keyboard navigation hook
  const { handleKeyDown: handleNavigationKeyDown, setFocused } = useKeyboardNavigation(
    rowId || "",
    columnId || "",
    keyboardNavigationManager
  );

  // Auto-focus only when shouldAutoFocus is true
  useEffect(() => {
    if (selectRef.current && !disabled && shouldAutoFocus) {
      selectRef.current.focus();
      // Register this cell as focused
      setFocused();
    }
  }, [shouldAutoFocus, disabled, setFocused]);

  // Update local value when prop value changes
  useEffect(() => {
    setLocalValue(String(value || ""));
  }, [value]);

  /**
   * Handle value change for both select and text input
   */
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
    const newValue = e.target.value;
    setLocalValue(newValue);

    // For empty string, pass null to indicate no selection
    onChange(newValue === "" ? null : newValue);
  };

  const handleBlur = () => {
    onBlur();
  };

  const handleFocus = () => {
    // Register this cell as focused when it receives focus
    setFocused();
  };

  /**
   * Blur the target element if it has a blur method
   */
  const blurTarget = (target: EventTarget) => {
    if ("blur" in target && typeof target.blur === "function") {
      target.blur();
    }
  };

  /**
   * Handle Enter key press
   */
  const handleEnterKey = (e: React.KeyboardEvent<HTMLSelectElement | HTMLInputElement>) => {
    e.preventDefault();
    blurTarget(e.target);
  };

  /**
   * Handle Escape key press
   */
  const handleEscapeKey = (e: React.KeyboardEvent<HTMLSelectElement | HTMLInputElement>) => {
    e.preventDefault();
    setLocalValue(String(value || ""));
    blurTarget(e.target);
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLSelectElement | HTMLInputElement>) => {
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
      default:
        // Allow normal dropdown navigation (arrow keys, etc.)
        break;
    }
  };

  // Load options dynamically for TABLEDIR fields if needed
  useEffect(() => {
    const loadDynamicOptions = async () => {
      // Check if this field needs dynamic option loading
      if (loadOptions && field.type === "tabledir" && (!field.refList || field.refList.length === 0)) {
        setIsLoadingDynamicOptions(true);
        try {
          const options = await loadOptions(field);
          setDynamicOptions(options);
        } catch (error) {
          console.error(`[SelectCellEditor] Failed to load options for ${field.name}:`, error);
          setDynamicOptions([]);
        } finally {
          setIsLoadingDynamicOptions(false);
        }
      }
    };

    loadDynamicOptions();
  }, [field.name, field.type, field.refList, loadOptions]);

  const entries = getFieldEntries(field);

  // Combine static and dynamic options. The values the server allows for the row (validation rule applied,
  // set by the row's initialization and by callouts) restrict the list, keeping the stored value.
  const options = useMemo(() => {
    const activeOptions = filterActiveListOptions(field.refList || [], value);
    const staticOptions = restrictListOptionsToEntries(activeOptions, entries, value);
    const combinedOptions = [...staticOptions, ...dynamicOptions];
    return combinedOptions;
  }, [field.refList, dynamicOptions, value, entries]);

  // Removed debugging logs to improve performance during scrolling

  /**
   * Get placeholder text for fallback input
   */
  const getFallbackPlaceholder = (): string => {
    return isLoadingDynamicOptions ? `Loading ${field.name} options...` : `Enter ${field.name}...`;
  };

  /**
   * Get error classes for inputs
   */
  const getErrorClasses = (): string => {
    return hasError ? "border-red-500 bg-red-50 text-red-900 placeholder-red-400" : "border-gray-300 bg-white";
  };

  /**
   * Get disabled classes for inputs
   */
  const getDisabledClasses = (): string => {
    return disabled ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "hover:border-gray-400";
  };

  /**
   * Check if we should render fallback input
   */
  const shouldRenderFallbackInput = (): boolean => {
    return (
      isLoadingDynamicOptions ||
      ((field.type === "tabledir" || !!field.referencedEntity) && options.length === 0 && !isLoadingDynamicOptions)
    );
  };

  /**
   * Render fallback text input for TABLEDIR fields
   */
  const renderFallbackInput = () => (
    <div className="inline-edit-tabledir-fallback">
      <input
        ref={selectRef as any}
        type="text"
        value={localValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        data-row-id={rowId}
        data-column-id={columnId}
        disabled={disabled}
        placeholder={getFallbackPlaceholder()}
        className={`
          inline-edit-input
          w-full
          px-2
          py-1
          border
          rounded
          text-sm
          focus:outline-none
          focus:ring-2
          focus:ring-blue-500
          focus:border-transparent
          ${getErrorClasses()}
          ${getDisabledClasses()}
        `}
        title={showTooltip && hasError ? t("table.cellEditor.hasValidationErrors") : undefined}
        aria-label={`${field.name} (TABLEDIR)`}
        aria-invalid={hasError}
        aria-describedby={hasError ? `${field.name}-error` : undefined}
      />
    </div>
  );

  // If we're loading options or this is a TABLEDIR field without options, render as text input
  if (shouldRenderFallbackInput()) {
    return renderFallbackInput();
  }

  return (
    <select
      ref={selectRef}
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      onFocus={handleFocus}
      onKeyDown={handleKeyDown}
      data-row-id={rowId}
      data-column-id={columnId}
      disabled={disabled}
      className={`
        inline-edit-select
        w-full
        px-2
        py-1
        border
        rounded
        text-sm
        focus:outline-none
        focus:ring-2
        focus:ring-blue-500
        focus:border-transparent
        ${getErrorClasses()}
        ${disabled ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "hover:border-gray-400 cursor-pointer"}
      `}
      title={showTooltip && hasError ? t("table.cellEditor.hasValidationErrors") : undefined}
      aria-label={field.name}
      aria-invalid={hasError}
      aria-describedby={hasError ? `${field.name}-error` : undefined}>
      {/* Empty option for no selection */}
      <option value="">{field.isMandatory ? "Select an option..." : "(None)"}</option>

      {/* Render options from refList */}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}

      {/* If no options available, show a message */}
      {options.length === 0 && (
        <option value="" disabled>
          No options available (Field: {field.name}, Type: {field.type})
        </option>
      )}
    </select>
  );
};

// Memoize the component for performance optimization
export const SelectCellEditor = React.memo(SelectCellEditorComponent, (prevProps, nextProps) => {
  return (
    prevProps.value === nextProps.value &&
    prevProps.hasError === nextProps.hasError &&
    prevProps.disabled === nextProps.disabled &&
    prevProps.rowId === nextProps.rowId &&
    prevProps.columnId === nextProps.columnId &&
    prevProps.field?.name === nextProps.field?.name &&
    JSON.stringify(prevProps.field?.refList) === JSON.stringify(nextProps.field?.refList) &&
    JSON.stringify(getFieldEntries(prevProps.field)) === JSON.stringify(getFieldEntries(nextProps.field))
  );
});

SelectCellEditor.displayName = "SelectCellEditor";

export default SelectCellEditor;
