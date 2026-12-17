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

import React, { type CSSProperties, type ReactElement, useMemo } from "react";
import { type Theme, useTheme, type SxProps } from "@mui/material";

export type TagSize = "small" | "medium";

/** Size of a tag that does not ask for one. */
export const DEFAULT_TAG_SIZE: TagSize = "medium";

/** Dimensions per size: `small` matches the text of dense rows such as grid cells. */
const TAG_DIMENSIONS: Record<
  TagSize,
  { height: string; padding: string; fontSize: string; fontWeight: number; lineHeight: string }
> = {
  medium: { height: "1.5rem", padding: "0 0.5rem", fontSize: "0.875rem", fontWeight: 500, lineHeight: "1.25rem" },
  small: { height: "1.25rem", padding: "0 0.375rem", fontSize: "0.75rem", fontWeight: 400, lineHeight: "1rem" },
};

type StylesType = {
  getColor: (customColor?: string) => string;
  getTextColor: (customColor?: string, customTextColor?: string) => string;
  getColoredIcon: (icon: ReactElement, customColor?: string, customTextColor?: string) => ReactElement;
  getChipStyles: (customColor?: string, customTextColor?: string, size?: TagSize) => CSSProperties;
  sx: {
    chipLabel: (icon?: ReactElement, size?: TagSize) => SxProps<Theme>;
  };
};

export const useStyle = (): StylesType => {
  const theme = useTheme();
  const self = useMemo(
    () => ({
      getColor: (customColor?: string): string => {
        if (customColor) {
          return customColor;
        }

        return theme.palette.specificColor.draft.contrastText;
      },
      getTextColor: (customTextColor?: string): string => {
        if (customTextColor) {
          return customTextColor;
        }

        return theme.palette.baselineColor.neutral[100];
      },
      getChipStyles: (
        customColor?: string,
        customTextColor?: string,
        size: TagSize = DEFAULT_TAG_SIZE
      ): CSSProperties => ({
        backgroundColor: self.getColor(customColor),
        color: self.getTextColor(customTextColor),
        height: TAG_DIMENSIONS[size].height,
        fontWeight: TAG_DIMENSIONS[size].fontWeight,
        cursor: "default",
        padding: TAG_DIMENSIONS[size].padding,
        fontFamily: "Inter, sans-serif",
        border: "none",
      }),
      sx: {
        chipLabel: (icon?: ReactElement, size: TagSize = DEFAULT_TAG_SIZE): SxProps<Theme> => ({
          "& .MuiChip-label": {
            fontFamily: "Inter",
            fontWeight: TAG_DIMENSIONS[size].fontWeight,
            fontSize: TAG_DIMENSIONS[size].fontSize,
            lineHeight: TAG_DIMENSIONS[size].lineHeight,
            padding: "0",
            margin: "0",
            paddingLeft: icon ? "0.25rem" : "0",
            // Only the text gives way when it does not fit, and it is cut off with an ellipsis
            minWidth: 0,
          },
        }),
      },
    }),
    [theme]
  );

  const getColoredIcon = (icon: ReactElement, customTextColor?: string): ReactElement => {
    return React.cloneElement(icon as React.ReactElement<{ style?: CSSProperties }>, {
      style: {
        ...(icon.props as { style?: CSSProperties }).style,
        color: self.getTextColor(customTextColor),
        // Follow the label color: the icons ship with a fixed fill that does not flip with the theme.
        fill: self.getTextColor(customTextColor),
        width: "1rem",
        height: "1rem",
        // The chip is a flex row: without this the icon shrinks when the text does not fit (ETC-107)
        minWidth: "1rem",
        flexShrink: 0,
        margin: "0",
        padding: "0",
      },
    });
  };

  return {
    ...self,
    getColoredIcon,
  };
};
