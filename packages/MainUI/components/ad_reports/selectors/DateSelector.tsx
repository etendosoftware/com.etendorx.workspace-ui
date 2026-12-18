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

import { memo, useEffect, useRef, useState } from "react";
import { InputAdornment, TextField } from "@mui/material";
import { styled } from "@mui/material/styles";
import CalendarIcon from "@workspaceui/componentlibrary/src/assets/icons/calendar.svg";
import DateTimePicker from "@workspaceui/componentlibrary/src/components/DateTimePicker";
import {
  formatBrowserDate,
  getLocaleDatePlaceholder,
  parseLocaleDate,
} from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import { useTranslation } from "@/hooks/useTranslation";
import type { DateSelectorProps } from "../../Form/FormView/types";
import { IconButton } from "@workspaceui/componentlibrary/src/components";
const StyledTextField = styled(TextField)(({ theme }) => ({
  "& .MuiInputBase-root": {
    borderRadius: theme.shape.borderRadius,
  },
  "& .MuiInputBase-input": {
    padding: theme.spacing(1, 0, 1, 1.5),
    margin: 0,
  },
}));

const INPUT_LABEL_PROPS = { shrink: true } as const;

const pad = (n: number) => String(n).padStart(2, "0");

/** The report parameters travel as `dd/MM/yyyy`, whatever pattern the installation shows. */
const toParameterValue = (date: Date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;

const fromParameterValue = (value?: string): Date | null => {
  if (!value) return null;
  const [day, month, year] = value.split("/").map(Number);
  if (!day || !month || !year) return null;
  return new Date(year, month - 1, day);
};

const DateSelector = memo(
  ({ label, name, value, onChange, onBlur, readOnly, required, error, helperText }: DateSelectorProps) => {
    const { t } = useTranslation();
    const translate = t as (key: string) => string;
    const inputRef = useRef<HTMLInputElement>(null);
    const isTypingRef = useRef(false);
    const [text, setText] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const [invalid, setInvalid] = useState(false);

    useEffect(() => {
      if (isTypingRef.current) return;
      const date = fromParameterValue(value);
      setText(date ? formatBrowserDate(date) : "");
    }, [value]);

    const emit = (next: string) => onChange({ target: { name, value: next } } as React.ChangeEvent<HTMLInputElement>);

    // What was typed is the date, written in the pattern of the installation
    const commit = (typed: string) => {
      isTypingRef.current = false;
      if (!typed.trim()) {
        setInvalid(false);
        emit("");
        return;
      }
      const date = parseLocaleDate(typed);
      if (!date) {
        setInvalid(true);
        return;
      }
      setInvalid(false);
      setText(formatBrowserDate(date));
      emit(toParameterValue(date));
    };

    const handlePickerChange = (date: Date | null) => {
      isTypingRef.current = false;
      setInvalid(false);
      emit(date ? toParameterValue(date) : "");
    };

    return (
      <>
        <StyledTextField
          fullWidth
          label={label}
          name={name}
          type="text"
          variant="standard"
          margin="normal"
          value={text}
          placeholder={getLocaleDatePlaceholder()}
          onChange={(e) => {
            isTypingRef.current = true;
            setInvalid(false);
            setText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
            else if (e.altKey && e.key === "ArrowDown" && !readOnly) {
              e.preventDefault();
              setIsOpen(true);
            }
          }}
          onBlur={(e) => {
            if (isTypingRef.current) commit(e.target.value);
            onBlur?.();
          }}
          disabled={readOnly}
          required={required}
          error={error || invalid}
          helperText={invalid ? translate("dateModal.invalidDate") : helperText}
          inputRef={inputRef}
          InputLabelProps={INPUT_LABEL_PROPS}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end" data-testid="InputAdornment__134851">
                <IconButton
                  onClick={() => !readOnly && setIsOpen((open) => !open)}
                  disabled={readOnly}
                  className="w-1 h-1"
                  aria-label={translate("common.openDatePicker")}
                  data-testid="IconButton__134851">
                  <CalendarIcon data-testid="CalendarIcon__134851" />
                </IconButton>
              </InputAdornment>
            ),
          }}
          data-testid="StyledTextField__134851"
        />
        {isOpen && (
          <DateTimePicker
            mode="date"
            value={fromParameterValue(value)}
            anchorEl={inputRef.current}
            onChange={handlePickerChange}
            onClose={() => setIsOpen(false)}
            t={translate}
            label={typeof label === "string" ? label : undefined}
            data-testid="DateTimePicker__134851"
          />
        )}
      </>
    );
  }
);

DateSelector.displayName = "DateSelector";

export default DateSelector;
