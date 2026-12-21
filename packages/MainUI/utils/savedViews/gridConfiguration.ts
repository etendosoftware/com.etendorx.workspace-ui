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

/**
 * Durable, per-user column configuration of the grids (classic `OBUIAPP_GridConfiguration`):
 * visibility, order, width, pinning and sorting of each tab, stored server-side in one AD_Preference per
 * user and window. The window store stays the source of truth while the window is open; this
 * module only restores it when the window opens and saves it after the user changes the columns.
 */

import type {
  MRT_ColumnPinningState,
  MRT_ColumnSizingState,
  MRT_SortingState,
  MRT_VisibilityState,
} from "material-react-table";
import {
  fetchGridConfiguration,
  saveGridConfiguration,
  type WindowGridConfiguration,
} from "@workspaceui/api-client/src/api/gridConfiguration";
import { useWindowStore } from "@/stores/windowStore";
import { logger } from "@/utils/logger";
import { getUserPinnedColumns, hasUserPinnedColumns, withFixedPinnedColumns } from "@/utils/table/columnState";
import { isDefaultSortingActive } from "@/utils/table/defaultOrderBy";
import type { GroupingSort } from "@/utils/table/grouping";
import type { TableState } from "@/utils/window/constants";
import { getWindowIdFromIdentifier } from "@/utils/window/utils";
import { registerSessionReset } from "@/utils/session/resetSessionState";
import { createPreloadCache } from "@/utils/savedViews/preload";

/** Column configuration of one tab, as stored in the preference. */
export interface ColumnConfiguration {
  version: 1;
  visibility: MRT_VisibilityState;
  order: string[];
  /** Absent when no column was resized. */
  sizing?: MRT_ColumnSizingState;
  /** Columns the user pinned (never the fixed ones); absent when none was pinned. */
  pinning?: MRT_ColumnPinningState;
  /** Columns the user sorted by (classic view state `sort`); absent while the grid keeps its default sort. */
  sorting?: MRT_SortingState;
  /**
   * Marks `sorting` as chosen by the user. Configurations stored before this mark may hold the default sort of
   * an older version as if the user had chosen it, so their sorting is ignored.
   */
  userSorted?: true;
}

/** Delay before a change is stored, so a burst of changes (dragging, several clicks) makes a single request. */
export const GRID_CONFIGURATION_SAVE_DELAY_MS = 1000;

const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();
const windowConfigurations = new Map<string, Promise<WindowGridConfiguration<ColumnConfiguration>>>();
/** Answers already received, so a grid can know on its first render whether anything is stored for its tab. */
const settledWindowConfigurations = new Map<string, WindowGridConfiguration<ColumnConfiguration>>();
/** Requests started when the user hovers a window, taken by its next opening. */
const preloadedConfigurations = createPreloadCache<WindowGridConfiguration<ColumnConfiguration>>();

const getTabKey = (windowIdentifier: string, tabId: string) => `${windowIdentifier}_${tabId}`;

/**
 * Builds the stored configuration of a tab from its table state, omitting the parts left at their defaults.
 *
 * @param table - Table state of the tab
 * @param defaultSorts - Default sorts of the tab: the grid shows them in its state, but the user did not choose them
 */
export const buildColumnConfiguration = (
  table: TableState,
  defaultSorts: readonly GroupingSort[]
): ColumnConfiguration => {
  const sizing = table.sizing ?? {};
  const pinning = table.pinning ?? {};
  const sorting = table.sorting ?? [];
  return {
    version: 1,
    visibility: table.visibility,
    order: table.order,
    ...(Object.keys(sizing).length > 0 && { sizing }),
    ...(hasUserPinnedColumns(pinning) && { pinning: getUserPinnedColumns(pinning) }),
    ...(!isDefaultSortingActive(sorting, defaultSorts) && { sorting, userSorted: true as const }),
  };
};

/**
 * Table fields to apply for a stored configuration: missing parts fall back to the defaults. The
 * sorting is only replaced when it was stored, so the grid otherwise keeps its default sort.
 */
export const toColumnTableState = (configuration: ColumnConfiguration): Partial<TableState> => ({
  visibility: configuration.visibility ?? {},
  order: configuration.order ?? [],
  sizing: configuration.sizing ?? {},
  pinning: withFixedPinnedColumns(configuration.pinning ?? {}),
  ...(configuration.sorting && { sorting: configuration.sorting }),
});

/** Drops the sorting of a configuration stored without the `userSorted` mark, keeping the rest of it. */
const withoutUnmarkedSorting = (configuration: ColumnConfiguration): ColumnConfiguration => {
  if (configuration.userSorted) {
    return configuration;
  }
  const { sorting: _sorting, ...columns } = configuration;
  return columns;
};

const fetchWindowConfiguration = async (
  windowIdentifier: string
): Promise<WindowGridConfiguration<ColumnConfiguration>> => {
  try {
    const response = await fetchGridConfiguration<ColumnConfiguration>(getWindowIdFromIdentifier(windowIdentifier));
    const tabs = Object.entries(response.configuration ?? {});
    return Object.fromEntries(tabs.map(([tabId, configuration]) => [tabId, withoutUnmarkedSorting(configuration)]));
  } catch (error) {
    logger.warn("[gridConfiguration] Failed to load the grid configuration:", error);
    return {};
  }
};

/**
 * Loads the stored configuration of every tab of an open window, with a single request shared by all its
 * tabs; a failure behaves as "nothing stored".
 */
export const loadWindowGridConfiguration = (
  windowIdentifier: string
): Promise<WindowGridConfiguration<ColumnConfiguration>> => {
  let request = windowConfigurations.get(windowIdentifier);
  if (!request) {
    const windowId = getWindowIdFromIdentifier(windowIdentifier);
    const pending = preloadedConfigurations.take(windowId) ?? fetchWindowConfiguration(windowIdentifier);
    pending.then((configuration) => {
      // A logout in between discarded this request: its answer belongs to the previous session
      if (windowConfigurations.get(windowIdentifier) === pending) {
        settledWindowConfigurations.set(windowIdentifier, configuration);
      }
    });
    request = pending;
    windowConfigurations.set(windowIdentifier, request);
  }
  return request;
};

/**
 * Starts loading the stored configuration of a window the user is about to open (hovering it), so its opening
 * does not wait for it. See `PRELOAD_MAX_AGE_MS`.
 */
export const preloadWindowGridConfiguration = (windowId: string): void =>
  preloadedConfigurations.preload(windowId, () => fetchWindowConfiguration(windowId));

/**
 * Stored configuration of a tab when the request of its window has already answered: `null` when nothing is
 * stored for the tab, `undefined` while the answer is not there yet.
 */
export const getSettledTabColumnConfiguration = (
  windowIdentifier: string,
  tabId: string
): ColumnConfiguration | null | undefined => {
  const configuration = settledWindowConfigurations.get(windowIdentifier);
  if (!configuration) return undefined;
  return configuration[tabId] ?? null;
};

/**
 * Loads the stored configuration of a tab. All the tabs of an open window share a single request;
 * a failure behaves as "nothing stored", so the grid keeps its metadata defaults.
 */
export const loadTabColumnConfiguration = async (
  windowIdentifier: string,
  tabId: string
): Promise<ColumnConfiguration | null> => {
  const configuration = await loadWindowGridConfiguration(windowIdentifier);
  return configuration[tabId] ?? null;
};

const cancelPendingSave = (key: string) => {
  clearTimeout(pendingSaves.get(key));
  pendingSaves.delete(key);
};

// Both caches belong to the user who is logging out: the configurations are their preferences
registerSessionReset(() => {
  for (const key of pendingSaves.keys()) {
    cancelPendingSave(key);
  }
  windowConfigurations.clear();
  settledWindowConfigurations.clear();
  preloadedConfigurations.clear();
});

const storeTabConfiguration = async (
  windowIdentifier: string,
  tabId: string,
  configuration: ColumnConfiguration | null
) => {
  // A request started before the configuration is stored would open the window with the previous one
  preloadedConfigurations.clear();
  try {
    await saveGridConfiguration(getWindowIdFromIdentifier(windowIdentifier), tabId, configuration);
  } catch (error) {
    logger.error("[gridConfiguration] Failed to store the grid configuration:", error);
  } finally {
    preloadedConfigurations.clear();
  }
};

const flushSave = (windowIdentifier: string, tabId: string, defaultSorts: readonly GroupingSort[]) => {
  pendingSaves.delete(getTabKey(windowIdentifier, tabId));
  const table = useWindowStore.getState().windows[windowIdentifier]?.tabs[tabId]?.table;
  if (!table) return;
  storeTabConfiguration(windowIdentifier, tabId, buildColumnConfiguration(table, defaultSorts));
};

/**
 * Stores the current column configuration of a tab after the user changed it. Debounced per tab:
 * the request reads the store when it runs, so it always sends the latest state.
 *
 * @param windowIdentifier - Window instance of the tab
 * @param tabId - Tab the user changed
 * @param defaultSorts - Default sorts of the tab, which are not stored
 */
export const scheduleGridConfigurationSave = (
  windowIdentifier: string,
  tabId: string,
  defaultSorts: readonly GroupingSort[]
): void => {
  preloadedConfigurations.clear();
  const key = getTabKey(windowIdentifier, tabId);
  cancelPendingSave(key);
  pendingSaves.set(
    key,
    setTimeout(() => flushSave(windowIdentifier, tabId, defaultSorts), GRID_CONFIGURATION_SAVE_DELAY_MS)
  );
};

/** Removes the stored configuration of a tab (back to the standard view), discarding any pending save. */
export const clearGridConfiguration = (windowIdentifier: string, tabId: string): Promise<void> => {
  cancelPendingSave(getTabKey(windowIdentifier, tabId));
  return storeTabConfiguration(windowIdentifier, tabId, null);
};
