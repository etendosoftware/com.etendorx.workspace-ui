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
import type { TabState, WindowState } from "@/utils/window/constants";
import { parseLinkCriteria } from "@/utils/window/linkCriteria";
import { buildNewRecordWindowData } from "@/utils/window/newRecordWindowData";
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

/** Grid of a tab without record: with its default filter, which the grid resolves, as from the menu. */
function buildGridTabState(tabLevel: number): TabState {
  const tabState = createDefaultTabState(tabLevel);
  return { ...tabState, table: { ...tabState.table, isImplicitFilterApplied: undefined } };
}

/** State of the window on a new record, on the record or, without one, on the grid of the tab. */
async function buildTargetWindowData(
  tab: Tab,
  { recordId, opensNewRecord }: RecordLinkTarget,
  windowIdentifier: string
): Promise<Partial<WindowState>> {
  const title = tab.window$_identifier ?? tab.title;
  if (opensNewRecord) {
    return buildNewRecordWindowData(tab.window, title);
  }
  if (!recordId) {
    return { title, tabs: { [tab.id]: buildGridTabState(tab.tabLevel) } };
  }
  return buildRecordWindowData({
    windowIdentifier,
    windowId: tab.window,
    tabId: tab.id,
    title,
    recordId,
    tabLevel: tab.tabLevel,
  });
}

/** Applies to the grid of the tab what the link asks for: its filter and the list behind the opened record. */
function applyGridOptions(tabState: TabState, { recordId, opensFullList, criteria }: RecordLinkTarget): TabState {
  const table = { ...tabState.table, linkCriteria: parseLinkCriteria(criteria) };
  const showsFullList = Boolean(recordId && opensFullList);
  return showsFullList
    ? { ...tabState, table, initializedWithDirectLink: false, opensFullList: true }
    : { ...tabState, table };
}

/** State of the window the link opens, as classic `openDirectTab`. Only the grid of its own tab is changed. */
async function buildLinkWindowData(
  tab: Tab,
  target: RecordLinkTarget,
  windowIdentifier: string
): Promise<Partial<WindowState>> {
  const windowData = await buildTargetWindowData(tab, target, windowIdentifier);
  const tabState = windowData.tabs?.[tab.id];
  if (!tabState) return windowData;
  return { ...windowData, tabs: { ...windowData.tabs, [tab.id]: applyGridOptions(tabState, target) } };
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

  const { tabId } = target;
  // A new record wins over the record of the link
  const recordId = target.opensNewRecord ? undefined : target.recordId;
  try {
    const windowId = (await Metadata.getTab(tabId))?.window;
    if (!windowId) return RECORD_LINK_RESULT.NOT_FOUND;

    // The window metadata only has the tabs the role can access, and fails without access to the window
    const { tabs } = await Metadata.getWindow(windowId);
    const tab = tabs.find(({ id }) => id === tabId);
    if (!tab) return RECORD_LINK_RESULT.NO_ACCESS;

    if (recordId && !(await recordExists({ windowId, tabId, recordId }))) return RECORD_LINK_RESULT.NOT_FOUND;

    const windowIdentifier = getNewWindowIdentifier(windowId);
    const windowData = await buildLinkWindowData(tab, { ...target, recordId }, windowIdentifier);
    onBeforeOpen?.();
    showWindow({ windowId, windowIdentifier, windowData });
    return RECORD_LINK_RESULT.OPENED;
  } catch (error) {
    logger.warn("[openRecordLink] Could not open the record of a message:", error);
    return isAccessDeniedError(error) ? RECORD_LINK_RESULT.NO_ACCESS : RECORD_LINK_RESULT.NOT_FOUND;
  }
}
