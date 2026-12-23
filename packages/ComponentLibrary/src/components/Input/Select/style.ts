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

import { useMemo } from "react";
import { type Theme, type SxProps, useTheme } from "@mui/material";
import { focusedFieldSx } from "../focusedFieldSx";

const OPTION_ACTIVE_BG = "var(--ui-option-active-bg)";

export const useStyle = () => {
  const theme = useTheme();

  return useMemo(() => {
    return {
      sx: {
        root: {
          "& .MuiInput-root": {
            fontSize: "0.875rem",
            fontWeight: 500,
            textAlign: "left",
            color: theme.palette.baselineColor.neutral[100],
            borderRadius: "0.75rem 0.75rem 0 0",
            "&:before": {
              borderColor: theme.palette.baselineColor.transparentNeutral[20],
            },
            "&:after": {
              borderColor: theme.palette.baselineColor.transparentNeutral[20],
              borderWidth: "0 0 1px",
            },
            // Disabled like the read-only form fields: no fill, the dotted underline marks it.
            "&.Mui-disabled": {
              color: theme.palette.baselineColor.transparentNeutral[50],
              backgroundColor: "transparent",
              "&:before": {
                borderColor: theme.palette.baselineColor.transparentNeutral[10],
              },
              "&:after": {
                borderColor: theme.palette.baselineColor.transparentNeutral[10],
              },
              "&:before, &:after": {
                borderBottom: `1px dotted ${theme.palette.baselineColor.transparentNeutral[70]}`,
              },
            },
          },
          ...focusedFieldSx,
          "& .MuiInputLabel-root": {
            color: theme.palette.baselineColor.neutral[80],
            fontWeight: "bold",
          },
        },
        labelProps: {
          fontSize: "0.875rem",
          fontWeight: 600,
          lineHeight: "1.25rem",
          color: theme.palette.baselineColor.neutral[80],
          overflow: "hidden",
        },
        props: {
          height: "3rem",
          padding: "0px 0.5rem",
        },
        startAdornment: {
          height: "1rem",
          width: "1rem",
          marginRight: "0.5rem",
        },
        imgIconLeft: {
          width: "1rem",
          height: "1rem",
          marginRight: "0.5rem",
        },
        buttonsContainer: {
          display: "flex",
          alignItems: "center",
        },
        helperTextContainer: {
          display: "flex",
          alignItems: "center",
          marginTop: "0.25rem",
          overflow: "hidden",
        },
        helperText: {
          fontSize: "0.875rem",
          fontWeight: 500,
          lineHeight: "1.25rem",
          color: theme.palette.baselineColor.transparentNeutral[50],
        },
        helperTextIcon: {
          width: "0.875rem",
          height: "0.875rem",
          marginRight: "0.188rem",
        },
        // The list and its options look like the ones of the form fields (`DropdownPortal` and `OptionItem`).
        optionsContainer: {
          borderRadius: "0.25rem",
          border: "1px solid var(--ui-line)",
          backgroundColor: "var(--ui-card-bg)",
          backgroundImage: "none",
          boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
        },
        optionText: {
          flex: 1,
          minWidth: 0,
          fontSize: "0.875rem",
          fontWeight: "inherit",
          lineHeight: "1.25rem",
          color: "inherit",
          overflowWrap: "anywhere",
        },
        dropdownIcons: {
          width: "0.875rem",
          height: "0.875rem",
        },
        checkIcon: {
          width: "1rem",
          height: "1rem",
          marginLeft: "0.5rem",
          color: "var(--color-dynamic-main)",
        },
        // The field always shows the selected option, so it has neither a caret nor selected text.
        notEditable: {
          "& .MuiInput-root .MuiInput-input": {
            caretColor: "transparent",
            cursor: "pointer",
            "&::selection": {
              color: "var(--ui-field-focus-fg)",
              backgroundColor: "transparent",
            },
          },
        },
        autocomplete: {
          "& .MuiAutocomplete-endAdornment": {
            marginRight: "0.5rem",
          },
          "& .MuiAutocomplete-clearIndicator": {
            marginRight: "0.063rem",
          },
        },
        listBox: {
          maxHeight: "15rem",
          padding: 0,
          "& .MuiAutocomplete-option": {
            padding: "0.75rem 1rem",
            color: "var(--color-baseline-90)",
            // Reached with the arrows or the mouse
            "&.Mui-focused": {
              backgroundColor: OPTION_ACTIVE_BG,
            },
            '&[aria-selected="true"]': {
              color: "var(--ui-option-selected-fg)",
              fontWeight: 500,
              backgroundColor: OPTION_ACTIVE_BG,
              "&.Mui-focused": {
                backgroundColor: OPTION_ACTIVE_BG,
              },
            },
          },
          "&::-webkit-scrollbar": {
            width: "0.375rem",
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: theme.palette.baselineColor.transparentNeutral[10],
            borderRadius: "0.625rem",
            "&:hover": {
              backgroundColor: theme.palette.baselineColor.transparentNeutral[50],
            },
          },
        },
      } satisfies Record<string, SxProps<Theme>>,
    };
  }, [theme]);
};
