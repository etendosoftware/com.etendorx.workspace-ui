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

/**
 * Focus of a MUI `standard` field, as the fields of the form view show it: the whole box is filled, underlined and
 * surrounded by the focus ring. The global ring (`global.css`) goes around the `input` alone, which here is only a
 * part of the box: it drew a frame around the text, between the icons. So the ring moves from the input to the box.
 *
 * The colours come from the theme variables of `global.css`, which have a value for the light and the dark theme.
 */
export const focusedFieldSx = {
  "& .MuiInput-root.Mui-focused": {
    backgroundColor: "var(--ui-field-focus-bg)",
    borderRadius: "0.25rem 0.25rem 0 0",
    outline: "2px solid var(--ui-focus-ring)",
    outlineOffset: "2px",
    "&:after": {
      borderBottom: "2px solid var(--ui-field-focus-border)",
    },
  },
  "& .MuiInput-root .MuiInput-input:focus-visible": {
    color: "var(--ui-field-focus-fg)",
    outline: "none",
  },
  // 3px above the place MUI gives it, always and not only on focus: the ring covered the bottom of its letters.
  "& .MuiInputLabel-shrink": {
    transform: "translate(0, -4.5px) scale(0.75)",
  },
};
