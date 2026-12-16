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

import { useCallback, useRef } from "react";
import type {
  MRT_ColumnFiltersState,
  MRT_VisibilityState,
  MRT_SortingState,
  MRT_ColumnSizingState,
  MRT_ColumnPinningState,
  MRT_Updater,
} from "material-react-table";
import {
  useWindowStore,
  DEFAULT_TABLE_STATE,
  DEFAULT_NAVIGATION_STATE,
  DEFAULT_TABLE_GROUPING,
  DEFAULT_TABLE_SUMMARIES,
} from "@/stores/windowStore";
import type { SummaryType } from "@/components/Table/HeaderContextMenu";
import { getNewActiveLevels, getNewActiveTabsByLevel } from "@/utils/table/utils";
import { DEFAULT_COLUMN_PINNING, DEFAULT_COLUMN_SIZING, resolveUpdater } from "@/utils/table/columnState";
import type { Criteria, Tab } from "@workspaceui/api-client/src/api/types";

interface UseTableStatePersistenceTabReturn {
  // State getters
  tableColumnFilters: MRT_ColumnFiltersState;
  tableColumnVisibility: MRT_VisibilityState;
  tableColumnSorting: MRT_SortingState;
  tableColumnOrder: string[];
  tableColumnGrouping: string[];
  tableColumnSizing: MRT_ColumnSizingState;
  tableColumnPinning: MRT_ColumnPinningState;
  tableColumnSummaries: Record<string, SummaryType>;
  /** Whether the grid is shown as a tree. */
  tableTreeView: boolean;
  isImplicitFilterApplied: boolean | undefined;

  advancedCriteria?: any;
  /** Filter of the link or process that opened the tab. */
  linkCriteria?: Criteria;
  activeLevels: number[];
  activeTabsByLevel: Map<number, string>;

  // State setters
  setTableColumnFilters: React.Dispatch<React.SetStateAction<MRT_ColumnFiltersState>>;
  setTableColumnVisibility: React.Dispatch<React.SetStateAction<MRT_VisibilityState>>;
  setTableColumnSorting: React.Dispatch<React.SetStateAction<MRT_SortingState>>;
  setTableColumnOrder: React.Dispatch<React.SetStateAction<string[]>>;
  setTableColumnGrouping: (grouping: string[]) => void;
  setTableColumnSizing: (updaterOrValue: MRT_Updater<MRT_ColumnSizingState>) => void;
  setTableColumnPinning: (updaterOrValue: MRT_Updater<MRT_ColumnPinningState>) => void;
  setTableColumnSummaries: (updaterOrValue: MRT_Updater<Record<string, SummaryType>>) => void;
  setIsImplicitFilterApplied: (value: boolean) => void;
  setAdvancedCriteria: (criteria: any) => void;
  /** Removes every filter the window was opened with: the one of the link and the default one of the tab. */
  clearLinkCriteria: () => void;
  setActiveLevel: (level: number, expand?: boolean) => void;
  setActiveTabsByLevel: (tab?: Tab) => void;
}

export const useTableStatePersistenceTab = ({
  windowIdentifier,
  tabId,
  tabLevel = 0,
  defaultSummaries = DEFAULT_TABLE_SUMMARIES,
}: {
  windowIdentifier: string;
  tabId: string;
  tabLevel?: number;
  /**
   * Summary functions the grid starts with while the tab has none of its own (the dictionary's, as classic
   * preloads them); once the user changes the summaries, even to none, the stored ones apply.
   */
  defaultSummaries?: Record<string, SummaryType>;
}): UseTableStatePersistenceTabReturn => {
  // Zustand store — stable action references
  const setTableFilters = useWindowStore((s) => s.setTableFilters);
  const setTableVisibility = useWindowStore((s) => s.setTableVisibility);
  const setTableSorting = useWindowStore((s) => s.setTableSorting);
  const setTableOrder = useWindowStore((s) => s.setTableOrder);
  const setTableGrouping = useWindowStore((s) => s.setTableGrouping);
  const setTableSizing = useWindowStore((s) => s.setTableSizing);
  const setTablePinning = useWindowStore((s) => s.setTableColumnPinning);
  const setTableSummaries = useWindowStore((s) => s.setTableSummaries);
  const setTableImplicitFilterApplied = useWindowStore((s) => s.setTableImplicitFilterApplied);
  const setTableAdvancedCriteria = useWindowStore((s) => s.setTableAdvancedCriteria);
  const applyTableViewState = useWindowStore((s) => s.applyTableViewState);
  const setNavigationActiveLevels = useWindowStore((s) => s.setNavigationActiveLevels);
  const setNavigationActiveTabsByLevel = useWindowStore((s) => s.setNavigationActiveTabsByLevel);

  // Imperative getters
  const getTableState = useCallback((wi: string, tid: string) => {
    return useWindowStore.getState().windows[wi]?.tabs[tid]?.table ?? DEFAULT_TABLE_STATE;
  }, []);
  const getNavigationState = useCallback((wi: string) => {
    return useWindowStore.getState().windows[wi]?.navigation ?? DEFAULT_NAVIGATION_STATE;
  }, []);

  // Subscribe reactively to the Zustand store for table and navigation state
  const currentTableState = useWindowStore(
    (s) => s.windows[windowIdentifier]?.tabs[tabId]?.table ?? DEFAULT_TABLE_STATE
  );

  const currentNavigationState = useWindowStore(
    (s) => s.windows[windowIdentifier]?.navigation ?? DEFAULT_NAVIGATION_STATE
  );

  // Create React-style setters that support both direct values and updater functions
  const setTableColumnFilters = useCallback(
    (updaterOrValue: MRT_ColumnFiltersState | ((prev: MRT_ColumnFiltersState) => MRT_ColumnFiltersState)) => {
      const currentFilters = getTableState(windowIdentifier, tabId).filters;
      const newFilters = typeof updaterOrValue === "function" ? updaterOrValue(currentFilters) : updaterOrValue;
      setTableFilters(windowIdentifier, tabId, newFilters, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTableFilters]
  );

  const setTableColumnVisibility = useCallback(
    (updaterOrValue: MRT_VisibilityState | ((prev: MRT_VisibilityState) => MRT_VisibilityState)) => {
      const currentVisibility = getTableState(windowIdentifier, tabId).visibility;
      const newVisibility = typeof updaterOrValue === "function" ? updaterOrValue(currentVisibility) : updaterOrValue;
      setTableVisibility(windowIdentifier, tabId, newVisibility, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTableVisibility]
  );

  const setTableColumnSorting = useCallback(
    (updaterOrValue: MRT_SortingState | ((prev: MRT_SortingState) => MRT_SortingState)) => {
      const currentSorting = getTableState(windowIdentifier, tabId).sorting;
      const newSorting = typeof updaterOrValue === "function" ? updaterOrValue(currentSorting) : updaterOrValue;
      setTableSorting(windowIdentifier, tabId, newSorting, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTableSorting]
  );

  const setTableColumnOrder = useCallback(
    (updaterOrValue: string[] | ((prev: string[]) => string[])) => {
      const currentOrder = getTableState(windowIdentifier, tabId).order;
      const newOrder = typeof updaterOrValue === "function" ? updaterOrValue(currentOrder) : updaterOrValue;
      setTableOrder(windowIdentifier, tabId, newOrder, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTableOrder]
  );

  const setTableColumnGrouping = useCallback(
    (grouping: string[]) => {
      setTableGrouping(windowIdentifier, tabId, grouping, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, setTableGrouping]
  );

  const setTableColumnSizing = useCallback(
    (updaterOrValue: MRT_Updater<MRT_ColumnSizingState>) => {
      const current = getTableState(windowIdentifier, tabId).sizing ?? DEFAULT_COLUMN_SIZING;
      setTableSizing(windowIdentifier, tabId, resolveUpdater(updaterOrValue, current), tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTableSizing]
  );

  const setTableColumnPinning = useCallback(
    (updaterOrValue: MRT_Updater<MRT_ColumnPinningState>) => {
      const current = getTableState(windowIdentifier, tabId).pinning ?? DEFAULT_COLUMN_PINNING;
      setTablePinning(windowIdentifier, tabId, resolveUpdater(updaterOrValue, current), tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTablePinning]
  );

  // Read by the summaries setter, so a first change starts from the defaults the grid shows (not from none).
  const defaultSummariesRef = useRef(defaultSummaries);
  defaultSummariesRef.current = defaultSummaries;

  const setTableColumnSummaries = useCallback(
    (updaterOrValue: MRT_Updater<Record<string, SummaryType>>) => {
      const current = getTableState(windowIdentifier, tabId).summaries ?? defaultSummariesRef.current;
      setTableSummaries(windowIdentifier, tabId, resolveUpdater(updaterOrValue, current), tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, getTableState, setTableSummaries]
  );

  const setIsImplicitFilterApplied = useCallback(
    (value: boolean) => {
      setTableImplicitFilterApplied(windowIdentifier, tabId, value, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, setTableImplicitFilterApplied]
  );

  const setAdvancedCriteria = useCallback(
    (criteria: any) => {
      setTableAdvancedCriteria(windowIdentifier, tabId, criteria, tabLevel);
    },
    [windowIdentifier, tabId, tabLevel, setTableAdvancedCriteria]
  );

  const clearLinkCriteria = useCallback(() => {
    applyTableViewState(
      windowIdentifier,
      tabId,
      { linkCriteria: undefined, filters: [], isImplicitFilterApplied: false },
      tabLevel
    );
  }, [windowIdentifier, tabId, tabLevel, applyTableViewState]);

  const setActiveLevel = useCallback(
    (level: number, expand?: boolean) => {
      const currentActiveLevels = getNavigationState(windowIdentifier).activeLevels;
      const newActiveLevels = getNewActiveLevels(currentActiveLevels, level, expand);
      setNavigationActiveLevels(windowIdentifier, newActiveLevels);
    },
    [windowIdentifier, getNavigationState, setNavigationActiveLevels]
  );

  const setActiveTabsByLevel = useCallback(
    (tab?: Tab) => {
      if (!tab) {
        setNavigationActiveTabsByLevel(windowIdentifier, new Map());
        return;
      }
      const currentActiveTabsByLevel = getNavigationState(windowIdentifier).activeTabsByLevel;
      const newActiveTabs = getNewActiveTabsByLevel(currentActiveTabsByLevel, tab.tabLevel, tab.id);
      setNavigationActiveTabsByLevel(windowIdentifier, newActiveTabs);
    },
    [windowIdentifier, getNavigationState, setNavigationActiveTabsByLevel]
  );

  return {
    // State getters - current values
    tableColumnFilters: currentTableState.filters,
    tableColumnVisibility: currentTableState.visibility,
    tableColumnSorting: currentTableState.sorting,
    tableColumnOrder: currentTableState.order,
    tableColumnGrouping: currentTableState.grouping ?? DEFAULT_TABLE_GROUPING,
    tableColumnSizing: currentTableState.sizing ?? DEFAULT_COLUMN_SIZING,
    tableColumnPinning: currentTableState.pinning ?? DEFAULT_COLUMN_PINNING,
    tableColumnSummaries: currentTableState.summaries ?? defaultSummaries,
    tableTreeView: currentTableState.treeView ?? false,
    isImplicitFilterApplied: currentTableState.isImplicitFilterApplied,
    advancedCriteria: currentTableState.advancedCriteria,
    linkCriteria: currentTableState.linkCriteria,
    activeLevels: currentNavigationState.activeLevels,
    activeTabsByLevel: currentNavigationState.activeTabsByLevel,

    // State setters - React-style setters
    setTableColumnFilters,
    setTableColumnVisibility,
    setTableColumnSorting,
    setTableColumnOrder,
    setTableColumnGrouping,
    setTableColumnSizing,
    setTableColumnPinning,
    setTableColumnSummaries,
    setIsImplicitFilterApplied,
    setAdvancedCriteria,
    clearLinkCriteria,
    setActiveLevel,
    setActiveTabsByLevel,
  };
};
