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

"use client";

import { create } from "zustand";
import { devtools } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import type {
  MRT_VisibilityState,
  MRT_ColumnFiltersState,
  MRT_SortingState,
  MRT_ColumnSizingState,
  MRT_ColumnPinningState,
} from "material-react-table";
import type { WindowContextState, WindowState, TabState, TableState, NavigationState } from "@/utils/window/constants";
import type { TabFormState } from "@/utils/url/constants";
import { TAB_MODES } from "@/utils/url/constants";
import { getWindowIdFromIdentifier, createDefaultTabState } from "@/utils/window/utils";
import { DEFAULT_SPLIT_STATE, clampSplitTableWidth } from "@/utils/window/splitView";
import type { SummaryType } from "@/components/Table/HeaderContextMenu";

// ---------------------------------------------------------------------------
// Internal helper: ensures window + tab exist in the draft (immer mutates)
// ---------------------------------------------------------------------------
function ensureTabExistsDraft(
  windows: WindowContextState,
  windowIdentifier: string,
  tabId: string,
  tabLevel = 0
): void {
  if (!windows[windowIdentifier]) {
    const windowId = getWindowIdFromIdentifier(windowIdentifier);
    windows[windowIdentifier] = {
      windowId,
      windowIdentifier,
      isActive: false,
      initialized: true,
      title: "",
      navigation: {
        activeLevels: [0],
        activeTabsByLevel: new Map(),
        initialized: false,
      },
      tabs: {
        [tabId]: createDefaultTabState(tabLevel),
      },
    };
    return;
  }
  if (!windows[windowIdentifier].tabs[tabId]) {
    windows[windowIdentifier].tabs[tabId] = createDefaultTabState(tabLevel);
  }
}

/**
 * Closes a tab's form in the draft.
 *
 * Split view only exists next to an open form, so closing the form also switches
 * it off: otherwise the next double click on a row would reopen the split
 * instead of the maximized form the user asked for. The proportion survives, so
 * reopening the split restores the width the user had chosen.
 */
function closeTabFormDraft(tab: TabState): void {
  // Assigning new objects over already empty ones would still register as a change and re-render the tab
  if (!tab.form || Object.keys(tab.form).length > 0) {
    tab.form = {};
  }
  if (!tab.split || tab.split.enabled) {
    tab.split = { ...(tab.split ?? DEFAULT_SPLIT_STATE), enabled: false };
  }
}

/**
 * Clears a child tab after its parent's selection changed. A child already in
 * form view is only cleared when the parent record actually changed.
 */
function clearChildTabDraft(tab: TabState, isParentSelectionChanging: boolean): void {
  const isInFormView = tab.form?.mode === TAB_MODES.FORM;
  if (isInFormView && !isParentSelectionChanging) {
    return;
  }
  if (tab.selectedRecord !== undefined) {
    delete tab.selectedRecord;
  }
  closeTabFormDraft(tab);
}

// ---------------------------------------------------------------------------
// Default table state (returned by getters when nothing exists yet)
// ---------------------------------------------------------------------------
export const DEFAULT_TABLE_STATE: TableState = {
  filters: [],
  visibility: {},
  sorting: [],
  order: [],
  isImplicitFilterApplied: undefined,
};

/**
 * Stable empty array returned by selectors when a tab has no stored section
 * preference. A fresh literal would break zustand's snapshot caching and cause
 * an endless re-render loop.
 */
export const DEFAULT_EXPANDED_SECTIONS: string[] = [];

/** Stable empty grouping returned when a tab is not grouped (same snapshot-caching reason). */
export const DEFAULT_TABLE_GROUPING: string[] = [];

/** Stable empty summaries returned when no column has a summary function (same snapshot-caching reason). */
export const DEFAULT_TABLE_SUMMARIES: Record<string, SummaryType> = {};

export const DEFAULT_NAVIGATION_STATE: NavigationState = {
  activeLevels: [0],
  activeTabsByLevel: new Map(),
  initialized: false,
};

// ---------------------------------------------------------------------------
// Store interface
// ---------------------------------------------------------------------------
export interface WindowStore {
  /** All open windows, keyed by windowIdentifier */
  windows: WindowContextState;

  // Recovery state — bridged from useGlobalUrlStateRecovery via WindowProvider
  isRecoveryLoading: boolean;
  recoveryError: string | null;
  /** Triggers URL-based recovery to re-run. Set by WindowProvider. */
  triggerRecovery: () => void;
  /**
   * How many windows were discarded because the current role has no access to them. Greater than
   * zero with no window left open means the page renders the full-screen Access Denied view.
   */
  accessDeniedWindowCount: number;
  setAccessDeniedWindowCount: (count: number) => void;

  // ---- Dirty tracking -----------------------------------------------------
  /** Tracks which windows have unsaved changes, keyed by source (e.g. "form:tabId", "table:tabId") */
  dirtyWindows: Record<string, Record<string, boolean>>;
  setWindowDirtySource: (windowIdentifier: string, sourceKey: string, isDirty: boolean) => void;

  // ---- Table state setters ------------------------------------------------
  setTableFilters: (
    windowIdentifier: string,
    tabId: string,
    filters: MRT_ColumnFiltersState,
    tabLevel?: number
  ) => void;
  setTableVisibility: (
    windowIdentifier: string,
    tabId: string,
    visibility: MRT_VisibilityState,
    tabLevel?: number
  ) => void;
  setTableSorting: (windowIdentifier: string, tabId: string, sorting: MRT_SortingState, tabLevel?: number) => void;
  setTableOrder: (windowIdentifier: string, tabId: string, order: string[], tabLevel?: number) => void;
  setTableGrouping: (windowIdentifier: string, tabId: string, grouping: string[], tabLevel?: number) => void;
  setTableImplicitFilterApplied: (
    windowIdentifier: string,
    tabId: string,
    isApplied: boolean,
    tabLevel?: number
  ) => void;
  setTableAdvancedCriteria: (windowIdentifier: string, tabId: string, criteria: any, tabLevel?: number) => void;
  setTableSizing: (windowIdentifier: string, tabId: string, sizing: MRT_ColumnSizingState, tabLevel?: number) => void;
  setTableSummaries: (
    windowIdentifier: string,
    tabId: string,
    summaries: Record<string, SummaryType>,
    tabLevel?: number
  ) => void;
  /** Shows the grid of a tab as a tree or as a flat grid. */
  setTableTreeView: (windowIdentifier: string, tabId: string, treeView: boolean, tabLevel?: number) => void;
  setTableColumnPinning: (
    windowIdentifier: string,
    tabId: string,
    pinning: MRT_ColumnPinningState,
    tabLevel?: number
  ) => void;
  /**
   * Replaces the given table fields at once (a saved view, a stored grid configuration or the
   * standard view). Unlike setTableVisibility it does not merge, so an empty visibility really
   * resets the columns to the metadata defaults.
   */
  applyTableViewState: (windowIdentifier: string, tabId: string, state: Partial<TableState>, tabLevel?: number) => void;

  // ---- Navigation setters ------------------------------------------------
  setNavigationActiveLevels: (windowIdentifier: string, activeLevels: number[]) => void;
  /** Stores the height of a child tab level once the user finishes resizing the parent/child split. */
  setNavigationSplitHeight: (windowIdentifier: string, level: number, height: number) => void;
  /** Replaces the heights of every child tab level (applying a saved view or the standard view). */
  setNavigationSplitHeights: (windowIdentifier: string, splitHeights: Record<number, number>) => void;
  setNavigationActiveTabsByLevel: (windowIdentifier: string, activeTabsByLevel: Map<number, string>) => void;
  setNavigationInitialized: (windowIdentifier: string, initialized: boolean) => void;

  // ---- Window lifecycle --------------------------------------------------
  setWindowActive: (params: { windowIdentifier: string; windowData?: Partial<WindowState> }) => void;
  /**
   * Replaces an open window with a new instance in the same position of the window bar, active: what classic
   * does when a window that is already open is opened again (a fresh view, or the record of a link).
   */
  replaceWindow: (params: {
    windowIdentifier: string;
    newWindowIdentifier: string;
    windowData?: Partial<WindowState>;
  }) => void;
  setWindowInactive: (windowIdentifier: string) => void;
  setAllWindowsInactive: () => void;
  cleanupWindow: (windowIdentifier: string) => void;
  cleanState: () => void;

  // ---- Form state --------------------------------------------------------
  setTabFormState: (windowIdentifier: string, tabId: string, formState: TabFormState, tabLevel?: number) => void;
  clearTabFormState: (windowIdentifier: string, tabId: string) => void;
  /** Persists the ids of the form sections the user has expanded in a tab. */
  setTabExpandedSections: (
    windowIdentifier: string,
    tabId: string,
    expandedSections: string[],
    tabLevel?: number
  ) => void;

  // ---- Split view (grid + form side by side) ------------------------------
  setTabSplitEnabled: (windowIdentifier: string, tabId: string, enabled: boolean, tabLevel?: number) => void;
  setTabSplitTableWidth: (windowIdentifier: string, tabId: string, tableWidth: number, tabLevel?: number) => void;

  // ---- Selection ---------------------------------------------------------
  setSelectedRecord: (windowIdentifier: string, tabId: string, recordId: string, tabLevel?: number) => void;
  clearSelectedRecord: (windowIdentifier: string, tabId: string) => void;
  clearChildrenSelections: (
    windowIdentifier: string,
    childTabIds: string[],
    isParentSelectionChanging?: boolean
  ) => void;
  setSelectedRecordAndClearChildren: (
    windowIdentifier: string,
    tabId: string,
    recordId: string,
    childTabIds: string[]
  ) => void;

  // ---- Direct-link init tracking -----------------------------------------
  setTabInitializedWithDirectLink: (windowIdentifier: string, tabId: string, initialized: boolean) => void;

  // ---- Bridge actions (called by WindowProvider) -------------------------
  /** Sync recovery state from useGlobalUrlStateRecovery hook into the store. */
  _setRecovery: (isLoading: boolean, error: string | null, triggerFn: () => void) => void;
  /**
   * Replace windows with recovered state (called once after recovery completes). The windows already open keep their
   * state and the last new one is shown, wherever its tab is: it can take the place of another one.
   */
  _initFromRecoveredWindows: (recoveredWindows: WindowState[]) => void;
}

// ---------------------------------------------------------------------------
// Store creation
// ---------------------------------------------------------------------------
/**
 * State of a window that is being opened, active, from the data the opener provides.
 *
 * @param windowIdentifier - Identifier of the new window instance (`windowId_timestamp`)
 * @param windowData - Initial title, tabs, navigation or external address
 */
function createWindowState(windowIdentifier: string, windowData?: Partial<WindowState>): WindowState {
  return {
    windowId: getWindowIdFromIdentifier(windowIdentifier),
    windowIdentifier,
    isActive: true,
    initialized: windowData?.initialized ?? false,
    title: windowData?.title ?? "",
    navigation: windowData?.navigation ?? {
      activeLevels: [0],
      activeTabsByLevel: new Map(),
      initialized: false,
    },
    tabs: windowData?.tabs ?? {},
    externalUrl: windowData?.externalUrl,
  };
}

export const useWindowStore = create<WindowStore>()(
  devtools(
    immer((set, get) => ({
      windows: {},
      isRecoveryLoading: false,
      recoveryError: null,
      triggerRecovery: () => {},
      accessDeniedWindowCount: 0,
      dirtyWindows: {},

      setAccessDeniedWindowCount: (count) =>
        set(
          (draft) => {
            draft.accessDeniedWindowCount = count;
          },
          false,
          "window/setAccessDeniedWindowCount"
        ),

      // ---- Table state setters ----------------------------------------
      setTableFilters: (windowIdentifier, tabId, filters, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.filters = filters;
          },
          false,
          "window/setTableFilters"
        ),

      setTableVisibility: (windowIdentifier, tabId, visibility, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            const current = draft.windows[windowIdentifier].tabs[tabId].table.visibility;
            draft.windows[windowIdentifier].tabs[tabId].table.visibility = { ...current, ...visibility };
          },
          false,
          "window/setTableVisibility"
        ),

      setTableSorting: (windowIdentifier, tabId, sorting, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.sorting = sorting;
          },
          false,
          "window/setTableSorting"
        ),

      setTableOrder: (windowIdentifier, tabId, order, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.order = order;
          },
          false,
          "window/setTableOrder"
        ),

      setTableGrouping: (windowIdentifier, tabId, grouping, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.grouping = grouping;
          },
          false,
          "window/setTableGrouping"
        ),

      setTableImplicitFilterApplied: (windowIdentifier, tabId, isApplied, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.isImplicitFilterApplied = isApplied;
          },
          false,
          "window/setTableImplicitFilterApplied"
        ),

      setTableAdvancedCriteria: (windowIdentifier, tabId, criteria, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.advancedCriteria = criteria;
          },
          false,
          "window/setTableAdvancedCriteria"
        ),

      setTableSizing: (windowIdentifier, tabId, sizing, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.sizing = sizing;
          },
          false,
          "window/setTableSizing"
        ),

      setTableSummaries: (windowIdentifier, tabId, summaries, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.summaries = summaries;
          },
          false,
          "window/setTableSummaries"
        ),

      setTableTreeView: (windowIdentifier, tabId, treeView, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.treeView = treeView;
          },
          false,
          "window/setTableTreeView"
        ),

      setTableColumnPinning: (windowIdentifier, tabId, pinning, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].table.pinning = pinning;
          },
          false,
          "window/setTableColumnPinning"
        ),

      applyTableViewState: (windowIdentifier, tabId, state, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            Object.assign(draft.windows[windowIdentifier].tabs[tabId].table, state);
          },
          false,
          "window/applyTableViewState"
        ),

      // ---- Navigation setters ------------------------------------------
      setNavigationActiveLevels: (windowIdentifier, activeLevels) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]) {
              const windowId = getWindowIdFromIdentifier(windowIdentifier);
              draft.windows[windowIdentifier] = {
                windowId,
                windowIdentifier,
                isActive: false,
                initialized: true,
                title: "",
                navigation: { activeLevels, activeTabsByLevel: new Map(), initialized: false },
                tabs: {},
              };
              return;
            }
            draft.windows[windowIdentifier].navigation.activeLevels = activeLevels;
          },
          false,
          "window/setNavigationActiveLevels"
        ),

      setNavigationSplitHeight: (windowIdentifier, level, height) =>
        set(
          (draft) => {
            const navigation = draft.windows[windowIdentifier]?.navigation;
            if (!navigation) return;
            navigation.splitHeights = { ...navigation.splitHeights, [level]: height };
          },
          false,
          "window/setNavigationSplitHeight"
        ),

      setNavigationSplitHeights: (windowIdentifier, splitHeights) =>
        set(
          (draft) => {
            const navigation = draft.windows[windowIdentifier]?.navigation;
            if (!navigation) return;
            navigation.splitHeights = splitHeights;
          },
          false,
          "window/setNavigationSplitHeights"
        ),

      setNavigationActiveTabsByLevel: (windowIdentifier, activeTabsByLevel) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]) {
              const windowId = getWindowIdFromIdentifier(windowIdentifier);
              draft.windows[windowIdentifier] = {
                windowId,
                windowIdentifier,
                isActive: false,
                initialized: true,
                title: "",
                navigation: { activeLevels: [0], activeTabsByLevel, initialized: false },
                tabs: {},
              };
              return;
            }
            draft.windows[windowIdentifier].navigation.activeTabsByLevel = activeTabsByLevel;
          },
          false,
          "window/setNavigationActiveTabsByLevel"
        ),

      setNavigationInitialized: (windowIdentifier, initialized) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]) return;
            draft.windows[windowIdentifier].navigation.initialized = initialized;
          },
          false,
          "window/setNavigationInitialized"
        ),

      // ---- Window lifecycle ------------------------------------------
      setWindowActive: ({ windowIdentifier, windowData }) =>
        set(
          (draft) => {
            // Opening a window makes any pending Access Denied view obsolete; without this it
            // would come back instead of the dashboard once this window is closed.
            draft.accessDeniedWindowCount = 0;

            // Deactivate all windows
            for (const winId of Object.keys(draft.windows)) {
              if (draft.windows[winId]) {
                draft.windows[winId].isActive = false;
              }
            }

            if (draft.windows[windowIdentifier]) {
              draft.windows[windowIdentifier].isActive = true;
              if (windowData) {
                Object.assign(draft.windows[windowIdentifier], windowData);
              }
            } else {
              draft.windows[windowIdentifier] = createWindowState(windowIdentifier, windowData);
            }
          },
          false,
          "window/setWindowActive"
        ),

      replaceWindow: ({ windowIdentifier, newWindowIdentifier, windowData }) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]) return;
            draft.accessDeniedWindowCount = 0;
            // Rebuilt in order so the new instance keeps the position of the one it replaces
            const windows: typeof draft.windows = {};
            for (const [identifier, win] of Object.entries(draft.windows)) {
              if (identifier === windowIdentifier) {
                windows[newWindowIdentifier] = createWindowState(newWindowIdentifier, windowData);
              } else {
                win.isActive = false;
                windows[identifier] = win;
              }
            }
            draft.windows = windows;
            delete draft.dirtyWindows[windowIdentifier];
          },
          false,
          "window/replaceWindow"
        ),

      setWindowInactive: (windowIdentifier) =>
        set(
          (draft) => {
            if (draft.windows[windowIdentifier]) {
              draft.windows[windowIdentifier].isActive = false;
            }
          },
          false,
          "window/setWindowInactive"
        ),

      setAllWindowsInactive: () =>
        set(
          (draft) => {
            for (const winId of Object.keys(draft.windows)) {
              if (draft.windows[winId]?.isActive) {
                draft.windows[winId].isActive = false;
              }
            }
          },
          false,
          "window/setAllWindowsInactive"
        ),

      cleanupWindow: (windowIdentifier) =>
        set(
          (draft) => {
            const windowToDelete = draft.windows[windowIdentifier];
            if (!windowToDelete) return;

            const wasActive = windowToDelete.isActive;
            const allIds = Object.keys(draft.windows);

            delete draft.windows[windowIdentifier];
            delete draft.dirtyWindows[windowIdentifier];

            if (wasActive && allIds.length > 1) {
              const deletedIdx = allIds.indexOf(windowIdentifier);
              let toActivate: string | null = null;

              if (deletedIdx > 0) {
                toActivate = allIds[deletedIdx - 1];
              } else if (deletedIdx < allIds.length - 1) {
                toActivate = allIds[deletedIdx + 1];
              }

              if (toActivate && draft.windows[toActivate]) {
                draft.windows[toActivate].isActive = true;
              }
            }
          },
          false,
          "window/cleanupWindow"
        ),

      cleanState: () =>
        set(
          (draft) => {
            draft.windows = {};
            draft.dirtyWindows = {};
            // Role change / logout: the previous role's denials no longer apply.
            draft.accessDeniedWindowCount = 0;
          },
          false,
          "window/cleanState"
        ),

      setWindowDirtySource: (windowIdentifier, sourceKey, isDirty) =>
        set(
          (draft) => {
            if (isDirty) {
              if (!draft.dirtyWindows[windowIdentifier]) {
                draft.dirtyWindows[windowIdentifier] = {};
              }
              draft.dirtyWindows[windowIdentifier][sourceKey] = true;
            } else {
              if (draft.dirtyWindows[windowIdentifier]) {
                delete draft.dirtyWindows[windowIdentifier][sourceKey];
              }
            }
          },
          false,
          "window/setWindowDirtySource"
        ),

      // ---- Form state ------------------------------------------------
      setTabFormState: (windowIdentifier, tabId, formState, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].form = formState;
          },
          false,
          "window/setTabFormState"
        ),

      clearTabFormState: (windowIdentifier, tabId) =>
        set(
          (draft) => {
            const tab = draft.windows[windowIdentifier]?.tabs[tabId];
            if (!tab) return;
            closeTabFormDraft(tab);
          },
          false,
          "window/clearTabFormState"
        ),

      // ---- Split view -------------------------------------------------
      // The chosen proportion survives closing a form, navigating between
      // records and parent-selection changes; only the `enabled` flag is reset
      // by `closeTabFormDraft`, since the split cannot outlive its form.
      setTabSplitEnabled: (windowIdentifier, tabId, enabled, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            const tab = draft.windows[windowIdentifier].tabs[tabId];
            tab.split = { ...(tab.split ?? DEFAULT_SPLIT_STATE), enabled };
          },
          false,
          "window/setTabSplitEnabled"
        ),

      setTabSplitTableWidth: (windowIdentifier, tabId, tableWidth, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            const tab = draft.windows[windowIdentifier].tabs[tabId];
            tab.split = { ...(tab.split ?? DEFAULT_SPLIT_STATE), tableWidth: clampSplitTableWidth(tableWidth) };
          },
          false,
          "window/setTabSplitTableWidth"
        ),
      // Replaces the whole list: collapsing a section must be able to remove ids.
      setTabExpandedSections: (windowIdentifier, tabId, expandedSections, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].expandedSections = expandedSections;
          },
          false,
          "window/setTabExpandedSections"
        ),

      // ---- Selection -------------------------------------------------
      setSelectedRecord: (windowIdentifier, tabId, recordId, tabLevel = 0) =>
        set(
          (draft) => {
            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId, tabLevel);
            draft.windows[windowIdentifier].tabs[tabId].selectedRecord = recordId;
          },
          false,
          "window/setSelectedRecord"
        ),

      clearSelectedRecord: (windowIdentifier, tabId) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]?.tabs[tabId]) {
              console.warn(`[clearSelectedRecord] Tab ${tabId} not found in window ${windowIdentifier}`);
              return;
            }
            delete draft.windows[windowIdentifier].tabs[tabId].selectedRecord;
          },
          false,
          "window/clearSelectedRecord"
        ),

      clearChildrenSelections: (windowIdentifier, childTabIds, isParentSelectionChanging = false) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]) {
              console.warn(`[clearChildrenSelections] Window ${windowIdentifier} not found in state`);
              return;
            }
            for (const tabId of childTabIds) {
              const tab = draft.windows[windowIdentifier].tabs[tabId];
              if (!tab) continue;
              clearChildTabDraft(tab, isParentSelectionChanging);
            }
          },
          false,
          "window/clearChildrenSelections"
        ),

      setSelectedRecordAndClearChildren: (windowIdentifier, tabId, recordId, childTabIds) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]) {
              console.warn(`[setSelectedRecordAndClearChildren] Window ${windowIdentifier} not found in state`);
              return;
            }

            const previousRecordId = draft.windows[windowIdentifier].tabs[tabId]?.selectedRecord;
            const isParentSelectionChanging = previousRecordId !== recordId;

            ensureTabExistsDraft(draft.windows, windowIdentifier, tabId);
            draft.windows[windowIdentifier].tabs[tabId].selectedRecord = recordId;

            for (const childTabId of childTabIds) {
              const tab = draft.windows[windowIdentifier].tabs[childTabId];
              if (!tab) continue;
              clearChildTabDraft(tab, isParentSelectionChanging);
            }
          },
          false,
          "window/setSelectedRecordAndClearChildren"
        ),

      // ---- Direct-link init tracking --------------------------------
      setTabInitializedWithDirectLink: (windowIdentifier, tabId, initialized) =>
        set(
          (draft) => {
            if (!draft.windows[windowIdentifier]?.tabs[tabId]) return;
            draft.windows[windowIdentifier].tabs[tabId].initializedWithDirectLink = initialized;
          },
          false,
          "window/setTabInitializedWithDirectLink"
        ),

      // ---- Bridge actions -------------------------------------------
      _setRecovery: (isLoading, error, triggerFn) =>
        set(
          (draft) => {
            draft.isRecoveryLoading = isLoading;
            draft.recoveryError = error;
            draft.triggerRecovery = triggerFn;
          },
          false,
          "window/_setRecovery"
        ),

      _initFromRecoveredWindows: (recoveredWindows) =>
        set(
          (draft) => {
            const openWindows = draft.windows;
            const shownIdentifier = recoveredWindows
              .map(({ windowIdentifier }) => windowIdentifier)
              .findLast((identifier) => !openWindows[identifier]);
            draft.windows = Object.fromEntries(
              recoveredWindows.map((recovered) => {
                const { windowIdentifier } = recovered;
                const state = openWindows[windowIdentifier] ?? recovered;
                return [windowIdentifier, { ...state, isActive: windowIdentifier === shownIdentifier }];
              })
            );
          },
          false,
          "window/_initFromRecoveredWindows"
        ),
    })),
    { name: "WindowStore" }
  )
);
