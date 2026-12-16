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

"use client";

import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import XIcon from "../../../assets/icons/x.svg";
import ChevronDownIcon from "../../../assets/icons/chevron-down.svg";
import {
  Autocomplete,
  type AutocompleteRenderInputParams,
  FormHelperText,
  InputAdornment,
  Paper,
  type PaperProps,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import type React from "react";
import { useState } from "react";
import { useStyle } from "./style";
import type { ISelectInput, Option as BaseOption } from "./types";
import { useTypeToSelect } from "./useTypeToSelect";

type OptionProps = React.HTMLAttributes<HTMLLIElement> & { key?: string };
type Option<T extends string = string> = BaseOption<T> & {
  iconLeft?: React.ReactNode;
};

const Select: React.FC<ISelectInput> = ({
  title,
  iconLeft,
  options = [],
  disabled = false,
  helperText,
  name,
  typeToSelect = false,
  ...props
}) => {
  const { sx } = useStyle();
  const theme = useTheme();
  const [inputValue, setInputValue] = useState<string>("");
  const [focused, setFocused] = useState<boolean>(false);
  const { handleKeyDown, announcement } = useTypeToSelect({
    enabled: typeToSelect,
    options,
    value: props.value,
    onChange: props.onChange,
    onKeyDown: props.onKeyDown,
  });

  // Use inline Paper renderer to avoid recreating a local component

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(event.target.value);
  };

  const handleFocus = () => {
    setFocused(true);
  };

  const handleBlur = () => {
    setFocused(false);
    setInputValue("");
  };

  const handleSelectionChange = (event: React.SyntheticEvent<Element, Event>, value: Option | null) => {
    props.onChange?.(event, value);
  };

  const getBackgroundFocus = (): string => {
    if (!focused || inputValue) {
      return "transparent";
    }
    return theme.palette.baselineColor.neutral[0];
  };

  const renderInput = (params: AutocompleteRenderInputParams) => (
    <TextField
      {...params}
      sx={{
        ...sx.root,
        "& .MuiInput-root": {
          ...sx.root["& .MuiInput-root"],
          backgroundColor: getBackgroundFocus(),
        },
      }}
      InputLabelProps={{
        style: sx.labelProps,
        shrink: true,
      }}
      InputProps={{
        ...params.InputProps,
        name,
        sx: sx.props,
        startAdornment: iconLeft && <InputAdornment position="start">{iconLeft}</InputAdornment>,
        endAdornment: <div style={sx.buttonsContainer}>{params.InputProps.endAdornment}</div>,
      }}
      // Typing does not filter the list, so the field must not be announced as one that does
      inputProps={typeToSelect ? { ...params.inputProps, "aria-autocomplete": "none" } : params.inputProps}
      label={title}
      variant="standard"
      onChange={handleInputChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      name={name}
    />
  );

  const renderOption = (params: OptionProps, option: Option<string>, { selected }: { selected: boolean }) => {
    const { key, ...otherParams } = params;
    return (
      <li
        key={option.value + params.key}
        style={{
          ...sx.optionContainer,
          backgroundColor: selected ? theme.palette.baselineColor.neutral[0] : undefined,
        }}
        {...otherParams}>
        {option?.iconLeft && <div style={{ marginRight: "0.5rem" }}>{option.iconLeft}</div>}
        <Typography
          className="textOption"
          color={selected ? theme.palette.dynamicColor.dark : theme.palette.baselineColor.neutral[90]}
          style={sx.optionText}>
          {option.title}
        </Typography>
        {selected && <CheckCircleIcon style={sx.checkIcon} />}
      </li>
    );
  };

  const paperComponent = (paperProps: PaperProps) => <Paper {...paperProps} sx={sx.optionsContainer} />;

  return (
    <>
      <Autocomplete
        {...props}
        disabled={disabled}
        options={options}
        getOptionLabel={(option) => option.title}
        clearIcon={
          <XIcon
            style={{ width: "0.875rem", height: "0.875rem", color: theme.palette.baselineColor.neutral[80] }}
            fill={theme.palette.baselineColor.neutral[80] as string}
          />
        }
        popupIcon={
          <ChevronDownIcon
            style={{ width: "0.875rem", height: "0.875rem" }}
            fill={theme.palette.baselineColor.neutral[80] as string}
          />
        }
        renderInput={renderInput}
        sx={sx.autocomplete}
        PaperComponent={paperComponent}
        ListboxProps={{
          sx: sx.listBox,
        }}
        onChange={handleSelectionChange}
        onKeyDown={handleKeyDown}
        renderOption={renderOption}
      />
      {typeToSelect && (
        <span className="sr-only" aria-live="polite">
          {announcement}
        </span>
      )}
      {helperText && (
        <FormHelperText component="div" style={sx.helperTextContainer}>
          {helperText.icon}
          {helperText.label && <span style={sx.helperText}>{helperText.label}</span>}
        </FormHelperText>
      )}
    </>
  );
};

export default Select;
