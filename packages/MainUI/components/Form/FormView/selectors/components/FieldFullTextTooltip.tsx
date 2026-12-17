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

import type React from "react";
import { useCallback } from "react";
import Tooltip, { type TooltipTrigger } from "@workspaceui/componentlibrary/src/components/Tooltip";
import { readCutTexts } from "@/utils/form/fullText";

interface FieldFullTextTooltipProps {
  /** Help of the field. It goes below the full text, because this tooltip replaces the native one that shows it. */
  help?: string;
  /** Layout classes of the box that holds the name and the control. */
  className: string;
  children: React.ReactNode;
}

/**
 * Wraps the name and the control of a form field or process parameter, and shows the full text of those that are cut
 * (see `utils/form/fullText.ts`) when the pointer is over the field or the keyboard reaches it. It wraps the whole
 * field because a read-only control ignores the pointer. When everything fits it does nothing.
 */
export const FieldFullTextTooltip = ({ help, className, children }: FieldFullTextTooltipProps) => {
  const resolveTitle = useCallback(
    (field: HTMLElement, trigger: TooltipTrigger) => {
      const cutTexts = readCutTexts(field);
      if (!cutTexts || !help || trigger === "focus") return cutTexts;
      return `${cutTexts}\n\n${help}`;
    },
    [help]
  );

  return (
    <Tooltip resolveTitle={resolveTitle} multiline containerClassName={className} data-testid="Tooltip__FieldFullText">
      {children}
    </Tooltip>
  );
};

export default FieldFullTextTooltip;
