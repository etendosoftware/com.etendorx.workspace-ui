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

import { NOT_TABBABLE } from "@/utils/form/focus";
import { useTranslation } from "@/hooks/useTranslation";
import { fullTextProps } from "@/utils/form/fullText";

/**
 * Up to three lines of 16px, which fit in the height of a field row (48px), so a long name never moves other fields.
 * The vertical margin keeps a one-line name as tall as a 20px line.
 */
const LABEL_TEXT_CLASSES = "line-clamp-3 break-words my-0.5 pr-[2px] text-sm leading-4 font-medium select-none";

interface LabelProps {
  htmlFor: string;
  name: string;
  onClick?: (e: React.MouseEvent) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  link?: boolean;
}

export default function Label({ htmlFor, name, onClick, onKeyDown, link }: LabelProps) {
  const { t } = useTranslation();
  return (
    <label
      htmlFor={htmlFor}
      className={`${LABEL_TEXT_CLASSES} ${link ? "text-(--ui-link) cursor-pointer" : "text-gray-700"}`}
      {...fullTextProps()}
      onClick={(e) => onClick?.(e)}
      onKeyDown={(e) => onKeyDown?.(e)}
      {...(link
        ? // Out of the tab sequence, as in Classic: a field is a single tab stop and its
          // label never takes the keyboard. The click still navigates.
          { role: "button", tabIndex: NOT_TABBABLE, "aria-label": t("table.columns.navigateToWindow") }
        : {})}>
      {name}
    </label>
  );
}
