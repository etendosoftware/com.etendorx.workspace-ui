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
import type React from "react";
import { useCallback, useRef, useEffect, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useLanguage } from "@/contexts/language";
import { useTranslation } from "@/hooks/useTranslation";
import { getNumericFormatOptions } from "@/utils";
import { evaluateMathExpression, isMathExpression, sanitizeMathExpression } from "@/utils/form/mathExpression";
import { isSameNumericValue } from "@/utils/form/numericValue";
import { TextInput } from "./components/TextInput";

type NumericType = "integer" | "decimal";

/** `setValue` options of a value typed by the user, with `dirtyOnEdit`. */
const EDITED_VALUE_OPTIONS = { shouldDirty: true } as const;

interface UnifiedNumericSelectorProps extends React.ComponentProps<typeof TextInput> {
  field: Field;
  type?: NumericType;
  /**
   * Marks the value the user types as edited (dirty). A process modal sets it, so a later
   * re-application of the process defaults (`keepDirtyValues`) keeps what the user typed.
   */
  dirtyOnEdit?: boolean;
}

interface NumericSelectorProps extends React.ComponentProps<typeof TextInput> {
  field: Field;
  type?: NumericType;
  dirtyOnEdit?: boolean;
}

export const UnifiedNumericSelector = ({
  field,
  type = "decimal",
  dirtyOnEdit = false,
  ...props
}: UnifiedNumericSelectorProps) => {
  const { register, setValue } = useFormContext();
  const editOptions = dirtyOnEdit ? EDITED_VALUE_OPTIONS : undefined;
  const { language } = useLanguage();
  const { t } = useTranslation();
  const formValue = useWatch({ name: field.hqlName });
  const [localValue, setLocalValue] = useState(formValue === null || formValue === undefined ? "" : String(formValue));
  const [isFocused, setIsFocused] = useState(false);
  // Message of the last invalid entry (an expression that cannot be evaluated, or decimals in an Integer).
  const [entryError, setEntryError] = useState<string | undefined>(undefined);

  const isInteger = type === "integer" || field.column.reference === "11";

  const getDecimalSeparator = useCallback((): string => {
    const locale = (language ?? "en_US").replace("_", "-");
    const parts = new Intl.NumberFormat(locale).formatToParts(1.1);
    return parts.find((p) => p.type === "decimal")?.value ?? ".";
  }, [language]);

  const normalizeDecimalInput = useCallback(
    (value: string): string => {
      const separator = getDecimalSeparator();
      return separator === "," ? value.replace(",", ".") : value;
    },
    [getDecimalSeparator]
  );

  // Thousands separators are presentation only: shown while the field is not being edited, and dropped on
  // focus so the value can be typed and parsed as before. Integers keep their plain format.
  const formatValue = useCallback(
    (value: number, grouped: boolean): string => {
      if (isInteger) {
        return String(value);
      }
      const locale = (language ?? "en_US").replace("_", "-");
      const formatOptions = getNumericFormatOptions(field.column?.reference, field.column?.valueFormat);
      return new Intl.NumberFormat(locale, { ...formatOptions, useGrouping: grouped }).format(value);
    },
    [isInteger, language, field.column]
  );

  const formatDisplayValue = useCallback((value: number): string => formatValue(value, true), [formatValue]);
  const formatEditValue = useCallback((value: number): string => formatValue(value, false), [formatValue]);

  // Whether the user typed in the field since it took the focus.
  const typedSinceFocusRef = useRef(false);

  useEffect(() => {
    // An invalid entry keeps the text the user typed, so it can be corrected instead of silently replaced.
    if (entryError) return;
    if (formValue === null || formValue === undefined) {
      if (!isFocused || !typedSinceFocusRef.current) setLocalValue("");
      return;
    }
    if (!isFocused) {
      setLocalValue(formatDisplayValue(Number(formValue)));
    } else if (!typedSinceFocusRef.current) {
      // A value set while the field has the focus and nothing was typed (a default, a script) is shown in the
      // editable format: leaving the field then is not a change, as in Classic.
      setLocalValue(formatEditValue(Number(formValue)));
    }
  }, [formValue, isFocused, formatDisplayValue, formatEditValue, entryError]);

  const getValidationRegex = useCallback(() => {
    return /^-?\d*[.,]?\d*$/;
  }, []);

  const parseValue = useCallback(
    (value: string): number | null => {
      // An empty entry stays null, also in a mandatory field: the save is blocked with a "required" message
      // (as in Classic) instead of storing a 0 the user never typed.
      if (value === "" || value === null || value === undefined) {
        return null;
      }

      const stringValue = String(value).trim();

      if (stringValue === "" || stringValue === "-" || stringValue === "." || stringValue === ",") {
        return null;
      }

      // Integers keep the decimals typed: the entry is reported as invalid, never altered.
      const numericValue = Number.parseFloat(normalizeDecimalInput(stringValue));

      return Number.isNaN(numericValue) ? null : numericValue;
    },
    [normalizeDecimalInput]
  );

  const handleClear = useCallback(() => {
    typedSinceFocusRef.current = true;
    setLocalValue("");
    setEntryError(undefined);
    setValue(field.hqlName, null, editOptions);

    if (props.onClear) {
      props.onClear();
    }
  }, [field.hqlName, props, setValue, editOptions]);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      let value = event.target.value;
      typedSinceFocusRef.current = true;
      setEntryError(undefined);

      // "=2*5" is an arithmetic expression, evaluated when the field is left.
      if (isMathExpression(value)) {
        setLocalValue(sanitizeMathExpression(value));
        return;
      }

      value = value.replace(/[^\d.,-]/g, "");
      value = value.replace(/(?!^)-/g, "");

      const separatorCount = (value.match(/[.,]/g) || []).length;
      if (separatorCount > 1) {
        return;
      }

      const regex = getValidationRegex();

      if (value === "" || regex.test(value)) {
        setLocalValue(value);

        if (props.onChange) {
          props.onChange(event);
        }
        // The form holds what is typed as it is typed, also when it already has changes: the callout of the field
        // runs as the user leaves it, before the blur handler below, and would read the previous value (ETC-63:
        // a new line, whose form is already modified by its product, never recalculated on a price change)
        const parsedValue = parseValue(value);
        // The same number typed another way ("2.640" for 2.64) is not an edit
        if (!isSameNumericValue(formValue, parsedValue)) {
          setValue(field.hqlName, parsedValue, editOptions);
        }
      }
    },
    [getValidationRegex, props, formValue, field.hqlName, parseValue, setValue, editOptions]
  );

  const handleFocus = useCallback(
    (event: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(true);
      typedSinceFocusRef.current = false;
      setEntryError(undefined);

      // Back to the editable (ungrouped) format. The grouped text cannot be parsed, so start from the form value.
      const currentValue = Number(formValue);
      if (formValue !== null && formValue !== undefined && formValue !== "" && !Number.isNaN(currentValue)) {
        setLocalValue(formatEditValue(currentValue));
      }

      if (props.onFocus) {
        props.onFocus(event);
      }
    },
    [props, formValue, formatEditValue]
  );

  const handleBlur = useCallback(
    (event: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(false);

      let parsedValue: number | null;
      if (isMathExpression(localValue)) {
        parsedValue = evaluateMathExpression(localValue, getDecimalSeparator());
        if (parsedValue === null) {
          // Keep the expression as typed so it can be fixed; the form keeps its previous value.
          setEntryError(t("form.expression.invalid"));
          if (props.onBlur) {
            props.onBlur(event);
          }
          return;
        }
      } else {
        parsedValue = parseValue(localValue);
      }
      // Leaving the field without changing its number is not an edit: the form keeps what it holds
      if (!isSameNumericValue(formValue, parsedValue)) {
        setValue(field.hqlName, parsedValue, editOptions);
      }

      if (isInteger && parsedValue !== null && !Number.isInteger(parsedValue)) {
        // The save is blocked while the field holds decimals (see validateIntegerFields).
        setEntryError(t("form.integer.invalidDecimal"));
        setLocalValue(String(parsedValue));
      } else if (parsedValue === null) {
        setLocalValue("");
      } else {
        setLocalValue(formatDisplayValue(parsedValue));
      }

      if (props.onBlur) {
        props.onBlur(event);
      }
    },
    [
      localValue,
      formValue,
      parseValue,
      field.hqlName,
      setValue,
      props,
      formatDisplayValue,
      editOptions,
      getDecimalSeparator,
      isInteger,
      t,
    ]
  );

  const registerProps = register(field.hqlName);

  return (
    <TextInput
      {...props}
      field={field}
      name={registerProps.name}
      onBlur={handleBlur}
      onChange={handleChange}
      onFocus={handleFocus}
      onClear={handleClear}
      value={localValue}
      errorText={entryError ?? props.errorText}
      ref={registerProps.ref}
      data-testid="TextInput__329fab"
    />
  );
};

export const NumericSelector = ({ type = "decimal", ...props }: NumericSelectorProps) => (
  <UnifiedNumericSelector {...props} type={type} data-testid="UnifiedNumericSelector__329fab" />
);

export const IntegerSelector = (props: { field: Field } & React.ComponentProps<typeof TextInput>) => (
  <UnifiedNumericSelector {...props} type="integer" data-testid="UnifiedNumericSelector__329fab" />
);
