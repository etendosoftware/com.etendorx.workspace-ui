import { useState, useMemo, type ChangeEvent } from "react";
import X from "../../../../../../ComponentLibrary/src/assets/icons/x.svg";
import {
  CLEAR_ICON_VISIBILITY_CLASSES,
  FIELD_BOX_GROUP_CLASS,
  NOT_TABBABLE,
  focusOwningField,
} from "@/utils/form/focus";
import type { TextInputProps } from "./types";
import { fieldIconColor } from "@/utils/form/activeFieldColors";
import { fullTextProps } from "@/utils/form/fullText";

export const TextInput = ({
  leftIcon,
  rightIcon,
  onLeftIconClick,
  onRightIconClick,
  label,
  readOnly,
  disabled,
  className,
  onChange,
  field,
  endAdornment,
  errorText,
  showClearButton = true,
  onClear,
  setValue,
  value,
  ...props
}: TextInputProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const isDisabled = disabled || readOnly;

  // Normalize value: convert null/undefined to empty string for controlled input
  const normalizedValue = value ?? "";

  const labelClassNames = useMemo(() => {
    const base = "flex items-center gap-1 font-medium text-sm leading-5 tracking-normal transition-colors";

    let color = "text-(--color-baseline-80)";

    if (isFocused && !isDisabled) {
      color = "text-(--color-baseline-100)";
    } else if (isDisabled) {
      color = "text-baseline-60";
    }

    return `${base} ${color}`;
  }, [isFocused, isDisabled]);

  const inputBaseClassNames = useMemo(() => {
    const paddingLeft = leftIcon ? "pl-10" : "pl-3";
    // The clear icon ends 36px from the right edge: 44px keep an 8px gap between the text and the icon.
    const paddingRight = showClearButton || rightIcon ? "pr-11" : "pr-3";

    // A long value ends in an ellipsis before the icon instead of being cut mid-letter.
    const base = `w-full ${paddingLeft} ${paddingRight} text-ellipsis rounded-t tracking-normal h-10.5 border-0 
      border-b-2 bg-(--color-transparent-neutral-5) border-(--color-transparent-neutral-30) 
      text-(--color-transparent-neutral-80) font-medium text-sm leading-5 
      focus:border-(--ui-field-focus-border) focus:text-(--ui-field-focus-fg) focus:bg-(--ui-field-focus-bg) focus:outline-none 
      hover:border-(--color-transparent-neutral-100) hover:bg-(--color-transparent-neutral-10)`;

    const disabledStyles =
      "bg-transparent rounded-t-lg cursor-not-allowed border-b-2 border-dotted border-(--color-transparent-neutral-40)";
    return isDisabled ? `${base} ${disabledStyles}` : base;
  }, [leftIcon, showClearButton, rightIcon, isDisabled]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (onChange) {
      onChange(e); // react-hook-form lo procesa
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    if (props.onFocus) props.onFocus(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    if (props.onBlur) props.onBlur(e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (props.onKeyDown) {
      props.onKeyDown(e);
    }
  };
  const handleClear = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (setValue) {
      setValue(""); // <-- solo si setValue está adaptado
    }
    if (onClear) onClear();
    focusOwningField(e.currentTarget);
  };

  const finalClassName = className ? `${inputBaseClassNames} ${className}` : inputBaseClassNames;
  const currentValue = normalizedValue;
  // A read-only text cannot be scrolled with the caret, so its field shows the full text. Never for a hidden password.
  const readOnlyTextProps = isDisabled && props.type !== "password" ? fullTextProps() : undefined;
  const showClear = showClearButton && !!currentValue && !isDisabled;

  return (
    <div className="w-full font-['Inter'] font-medium">
      {label && (
        <label htmlFor={props.id || props.name} className={labelClassNames}>
          {label}
          {field.isMandatory && <span className="text-error-main ml-1">*</span>}
        </label>
      )}
      <div
        className={`${FIELD_BOX_GROUP_CLASS} relative flex items-center w-full ${isDisabled ? "pointer-events-none" : ""}`}>
        {leftIcon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center">
            <button
              type="button"
              onClick={onLeftIconClick}
              className="p-1 focus:outline-none"
              disabled={isDisabled}
              tabIndex={NOT_TABBABLE}>
              {leftIcon}
            </button>
          </div>
        )}

        <input
          className={finalClassName}
          disabled={isDisabled}
          readOnly={readOnly}
          aria-label={field.name}
          aria-required={field.isMandatory}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          value={normalizedValue}
          {...props}
          {...readOnlyTextProps}
        />

        {showClear && (
          <button
            type="button"
            onClick={handleClear}
            tabIndex={NOT_TABBABLE}
            className={`absolute right-3 top-1/2 transform -translate-y-1/2 p-1 transition-colors z-10 flex items-center justify-center ${CLEAR_ICON_VISIBILITY_CLASSES}`}>
            <X className={`h-4 w-4 ${fieldIconColor(isFocused)}`} data-testid={`X__${field.id}`} />
          </button>
        )}

        {endAdornment}
      </div>
      <div className="h-0">{errorText && <p className="text-xs text-red-500 mt-1">{errorText}</p>}</div>
    </div>
  );
};
