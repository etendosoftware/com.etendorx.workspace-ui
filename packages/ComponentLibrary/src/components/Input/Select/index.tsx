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

/** Space between the field and its list, so the list does not cover the focus ring of the field. */
const LIST_OFFSET_PX = 5;
const LIST_POPPER_PROPS = { modifiers: [{ name: "offset", options: { offset: [0, LIST_OFFSET_PX] } }] };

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
  const [isOpen, setIsOpen] = useState(false);
  const { handleKeyDown, handleHighlightChange, announcement } = useTypeToSelect({
    enabled: typeToSelect,
    isOpen,
    onOpen: () => setIsOpen(true),
    options,
    value: props.value,
    onChange: props.onChange,
    onKeyDown: props.onKeyDown,
  });

  const handleSelectionChange = (event: React.SyntheticEvent<Element, Event>, value: Option | null) => {
    props.onChange?.(event, value);
  };

  const renderInput = (params: AutocompleteRenderInputParams) => (
    <TextField
      {...params}
      sx={typeToSelect ? { ...sx.root, ...sx.notEditable } : sx.root}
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
      name={name}
    />
  );

  const renderOption = (params: OptionProps, option: Option<string>, { selected }: { selected: boolean }) => {
    const { key, ...otherParams } = params;
    return (
      <li key={option.value + params.key} {...otherParams}>
        {option?.iconLeft && <div style={{ marginRight: "0.5rem" }}>{option.iconLeft}</div>}
        <Typography style={sx.optionText}>{option.title}</Typography>
        {selected && <CheckCircleIcon style={sx.checkIcon} />}
      </li>
    );
  };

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
        slotProps={{ paper: { sx: sx.optionsContainer }, popper: LIST_POPPER_PROPS }}
        open={isOpen}
        onOpen={() => setIsOpen(true)}
        onClose={() => setIsOpen(false)}
        onHighlightChange={handleHighlightChange}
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
