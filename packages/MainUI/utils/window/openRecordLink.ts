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
import type { Tab } from "@workspaceui/api-client/src/api/types";
import type { RecordLinkTarget } from "@/utils/window/openDirectTabCall";
import type { WindowState } from "@/utils/window/constants";
import { buildRecordWindowData } from "@/utils/window/recordWindowData";
import { recordExists } from "@/utils/window/recordExists";
import { showWindow } from "@/utils/window/showWindow";
import { createDefaultTabState, getNewWindowIdentifier } from "@/utils/window/utils";
import { isAccessDeniedError } from "@/utils/accessDenied";
import { logger } from "@/utils/logger";

export const RECORD_LINK_RESULT = {
  OPENED: "opened",
  NO_ACCESS: "noAccess",
  NOT_FOUND: "notFound",
} as const;

export type RecordLinkResult = (typeof RECORD_LINK_RESULT)[keyof typeof RECORD_LINK_RESULT];

/** The ids come from the HTML of a message and are sent in request addresses. */
const VALID_ID = /^[\w-]+$/;

const isValidTarget = ({ tabId, recordId }: RecordLinkTarget): boolean =>
  VALID_ID.test(tabId) && (recordId === undefined || VALID_ID.test(recordId));

/** The grid behind the opened record shows its normal list instead of only that record. Its ancestors keep it. */
function withFullList(windowData: Partial<WindowState>, tabId: string): Partial<WindowState> {
  const tabState = windowData.tabs?.[tabId];
  if (!tabState) return windowData;
  const fullListState = { ...tabState, initializedWithDirectLink: false, opensFullList: true };
  return { ...windowData, tabs: { ...windowData.tabs, [tabId]: fullListState } };
}

/** State of the window on the record or, without one, on the grid of the tab, as classic `openDirectTab`. */
async function buildLinkWindowData(
  tab: Tab,
  { recordId, opensFullList }: RecordLinkTarget,
  windowIdentifier: string
): Promise<Partial<WindowState>> {
  const title = tab.window$_identifier ?? tab.title;
  if (!recordId) {
    return { title, tabs: { [tab.id]: createDefaultTabState(tab.tabLevel) } };
  }
  const windowData = await buildRecordWindowData({
    windowIdentifier,
    windowId: tab.window,
    tabId: tab.id,
    title,
    recordId,
    tabLevel: tab.tabLevel,
  });
  return opensFullList ? withFullList(windowData, tab.id) : windowData;
}

/**
 * Opens the record a link of a server message points to, as classic `OB.Utilities.openDirectTab`. It only
 * uses the metadata and the window store, so it also works from a toast, which is outside the providers.
 *
 * @param target - Tab and record of the link
 * @param onBeforeOpen - Runs once the record is known to open, before its window is shown
 * @returns Whether it was opened or why it was not
 */
export async function openRecordLink(target: RecordLinkTarget, onBeforeOpen?: () => void): Promise<RecordLinkResult> {
  if (!isValidTarget(target)) return RECORD_LINK_RESULT.NOT_FOUND;

  const { tabId, recordId } = target;
  try {
    const windowId = (await Metadata.getTab(tabId))?.window;
    if (!windowId) return RECORD_LINK_RESULT.NOT_FOUND;

    // The window metadata only has the tabs the role can access, and fails without access to the window
    const { tabs } = await Metadata.getWindow(windowId);
    const tab = tabs.find(({ id }) => id === tabId);
    if (!tab) return RECORD_LINK_RESULT.NO_ACCESS;

    if (recordId && !(await recordExists({ windowId, tabId, recordId }))) return RECORD_LINK_RESULT.NOT_FOUND;

    const windowIdentifier = getNewWindowIdentifier(windowId);
    const windowData = await buildLinkWindowData(tab, target, windowIdentifier);
    onBeforeOpen?.();
    showWindow({ windowId, windowIdentifier, windowData });
    return RECORD_LINK_RESULT.OPENED;
  } catch (error) {
    logger.warn("[openRecordLink] Could not open the record of a message:", error);
    return isAccessDeniedError(error) ? RECORD_LINK_RESULT.NO_ACCESS : RECORD_LINK_RESULT.NOT_FOUND;
  }
}
