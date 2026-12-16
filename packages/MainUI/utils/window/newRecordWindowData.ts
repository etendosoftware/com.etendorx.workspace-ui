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

import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import { NEW_RECORD_ID } from "@/utils/url/constants";
import type { WindowState } from "@/utils/window/constants";
import { createDefaultTabState, getNewTabFormState } from "@/utils/window/utils";

/**
 * Window state of a new record. As in classic ("new is only supported for the top tab"), the record is
 * created in the top tab of the window, whatever tab was asked for.
 *
 * @param windowId - Window that opens
 * @param title - Title of the window
 */
export async function buildNewRecordWindowData(windowId: string, title: string): Promise<Partial<WindowState>> {
  const windowMetadata = await Metadata.getWindow(windowId);
  const topTab = windowMetadata.tabs.find((tab) => tab.tabLevel === 0);
  if (!topTab) {
    return { title, initialized: true };
  }
  return {
    title,
    tabs: { [topTab.id]: { ...createDefaultTabState(0), form: getNewTabFormState(NEW_RECORD_ID) } },
  };
}
