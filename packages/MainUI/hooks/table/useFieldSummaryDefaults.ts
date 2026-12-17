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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { useMemo } from "react";
import type { Tab } from "@workspaceui/api-client/src/api/types";
import type { SummaryType } from "@/components/Table/HeaderContextMenu";
import { getFieldSummaryDefaults } from "@/utils/table/summaries";

/**
 * The summary functions the dictionary gives the grid of a tab (classic preloads them in the grid fields). The grid,
 * its toolbar (saved views) and the standard view use the same ones.
 *
 * @param tab - The tab of the grid
 * @returns The summary function of each column, by column id; stable while the tab metadata does not change
 */
export function useFieldSummaryDefaults(tab: Tab | null | undefined): Record<string, SummaryType> {
  const fields = tab?.fields;
  const allowSummaryFunctions = tab?.allowSummaryFunctions;
  return useMemo(() => getFieldSummaryDefaults(fields, allowSummaryFunctions), [fields, allowSummaryFunctions]);
}
