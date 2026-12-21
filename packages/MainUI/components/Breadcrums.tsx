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

import { useCallback, useMemo, useRef } from "react";
import Breadcrumb from "@workspaceui/componentlibrary/src/components/Breadcrums";
import type { BreadcrumbItem } from "@workspaceui/componentlibrary/src/components/Breadcrums/types";
import { usePathname } from "next/navigation";
import type React from "react";
import { ROUTE_IDS } from "../constants/breadcrumb";
import { useMetadataContext } from "../hooks/useMetadataContext";
import { useTranslation } from "../hooks/useTranslation";
import type { Tab } from "@workspaceui/api-client/src/api/types";
import { NEW_RECORD_ID, TAB_MODES } from "@/utils/url/constants";
import { useCurrentRecord } from "@/hooks/useCurrentRecord";
import { useWindowStore } from "@/stores/windowStore";
import { useFocusContext } from "@/contexts/focus";
import { useTableStatePersistenceTab } from "@/hooks/useTableStatePersistenceTab";
import { useFavoritesStore } from "@/stores/favoritesStore";
import { useSelected } from "@/hooks/useSelected";
import { IDLE_ICON_COLOR } from "@/utils/form/activeFieldColors";

interface BreadcrumbProps {
  allTabs: Tab[][];
}

// Maximum number of tab levels the breadcrumb supports.
// React hooks must be called the same number of times every render,
// so we pre-allocate this many useCurrentRecord calls.
const MAX_BREADCRUMB_LEVELS = 5;
const StarIcon = ({ filled, ...props }: React.SVGProps<SVGSVGElement> & { filled: boolean }) => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}>
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

const AppBreadcrumb: React.FC<BreadcrumbProps> = ({ allTabs }) => {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { window: activeWindowMetadata, getWindowMetadata } = useMetadataContext();

  // Zustand store — reactive value
  const windowsObj = useWindowStore((s) => s.windows);
  const activeWindow = useMemo(() => {
    const wins = Object.values(windowsObj);
    return wins.find((w) => w.isActive) ?? null;
  }, [windowsObj]);

  const windowIdentifier = activeWindow?.windowIdentifier;
  const windowId = activeWindow?.windowId;
  const window = windowId ? getWindowMetadata(windowId) : activeWindowMetadata;

  // Zustand store — stable action/getter references
  const getTabFormState = useCallback((windowIdentifier: string, tabId: string) => {
    return useWindowStore.getState().windows[windowIdentifier]?.tabs[tabId]?.form;
  }, []);
  const clearTabFormState = useWindowStore((s) => s.clearTabFormState);
  const clearSelectedRecord = useWindowStore((s) => s.clearSelectedRecord);
  const clearChildrenSelections = useWindowStore((s) => s.clearChildrenSelections);
  const setAllWindowsInactive = useWindowStore((s) => s.setAllWindowsInactive);
  const { graph } = useSelected();
  const favoriteWindowIds = useFavoritesStore((s) => s.favoriteWindowIds);
  const toggle = useFavoritesStore((s) => s.toggle);
  const menuIdByWindowId = useFavoritesStore((s) => s.menuIdByWindowId);
  const focusScope = useMemo(() => allTabs.flat().map((tab) => tab.id), [allTabs]);
  const { activeFocusId, setFocus } = useFocusContext(focusScope);

  const { setActiveLevel, activeTabsByLevel, activeLevels } = useTableStatePersistenceTab({
    windowIdentifier: windowIdentifier || "",
    tabId: "",
  });

  const allTabsFormatted = useMemo(() => allTabs.flat(), [allTabs]);
  const currentTab = useMemo(() => {
    if (!windowId || allTabsFormatted.length === 0) return undefined;

    const normalizedWindowId = windowId.split("_")[0];

    let tab = allTabsFormatted.find((tab) => tab.window === normalizedWindowId);

    if (!tab && window && window.window$_identifier === normalizedWindowId) {
      tab = allTabsFormatted[0];
    }

    if (!tab) {
      tab = allTabsFormatted.find((t) => t.window$_identifier === normalizedWindowId);
    }

    return tab;
  }, [allTabsFormatted, windowId, window]);

  const level0TabId = activeTabsByLevel?.get(0) ?? currentTab?.id;

  // Build tab object for each level. For each level:
  //   - Level 0: use activeTabsByLevel.get(0) ?? currentTab
  //   - Level N≥1: use activeTabsByLevel.get(N) first; if absent (child tab was auto-shown
  //     without an explicit tab-header click), fall back to the first tab at that level
  //     that currently has a selected record in activeWindow.tabs.
  const tabByLevel = useMemo(() => {
    const result: Array<Tab | undefined> = [];
    for (let i = 0; i < MAX_BREADCRUMB_LEVELS; i++) {
      const tabIdFromMap = i === 0 ? level0TabId : activeTabsByLevel?.get(i);
      if (tabIdFromMap) {
        const tab = allTabsFormatted.find((t) => t.id === tabIdFromMap);
        if (tab) {
          result.push(tab);
          continue;
        }
      }
      // Fallback for levels ≥ 1: find any tab at this level that has a selected record
      if (i > 0 && activeWindow?.tabs) {
        result.push(allTabsFormatted.find((t) => t.tabLevel === i && Boolean(activeWindow.tabs[t.id]?.selectedRecord)));
      } else {
        result.push(undefined);
      }
    }
    return result;
  }, [level0TabId, activeTabsByLevel, allTabsFormatted, activeWindow]);

  const recordIdByLevel = useMemo(
    () => tabByLevel.map((tab) => (tab?.id ? activeWindow?.tabs?.[tab.id]?.selectedRecord : undefined)),
    [tabByLevel, activeWindow]
  );

  // Fixed-count hook calls — React rules require the same number of hooks every render.
  // Slots beyond the active level count receive tab=undefined, recordId=undefined,
  // which useCurrentRecord handles gracefully (returns empty record).
  const { record: record0 } = useCurrentRecord({ tab: tabByLevel[0], recordId: recordIdByLevel[0] });
  const { record: record1 } = useCurrentRecord({ tab: tabByLevel[1], recordId: recordIdByLevel[1] });
  const { record: record2 } = useCurrentRecord({ tab: tabByLevel[2], recordId: recordIdByLevel[2] });
  const { record: record3 } = useCurrentRecord({ tab: tabByLevel[3], recordId: recordIdByLevel[3] });
  const { record: record4 } = useCurrentRecord({ tab: tabByLevel[4], recordId: recordIdByLevel[4] });

  // One ref slot per level to persist last-valid labels across render cycles during fetches
  const lastValidLabelsRef = useRef<Array<string | undefined>>(Array(MAX_BREADCRUMB_LEVELS).fill(undefined));

  const isNewRecord = useCallback(() => pathname.includes("/NewRecord"), [pathname]);

  // Window-title click goes back to the level-0 grid: it collapses the view to level-0, transfers focus
  // and, when the level-0 tab is showing a record form, closes that form (like Classic, the grid comes back
  // with the record still selected). It MUST NOT touch the selected record (breadcrumb stays):
  // calling graph.clear/clearSelected here would emit "unselected", which Table reacts to by clearing
  // its row selection, which in turn calls clearSelectedRecord in WindowContext and drops the breadcrumb
  // record + URL ri_N param. Only the form state is cleared.
  const handleWindowTitleClick = useCallback(() => {
    if (level0TabId && windowIdentifier) {
      const formState = getTabFormState(windowIdentifier, level0TabId);
      if (formState?.mode === TAB_MODES.FORM) {
        clearTabFormState(windowIdentifier, level0TabId);
      }
    }
    setActiveLevel(0);
    if (level0TabId) setFocus(level0TabId);
  }, [setActiveLevel, setFocus, level0TabId, windowIdentifier, getTabFormState, clearTabFormState]);

  const breadcrumbItems = useMemo(() => {
    const items: BreadcrumbItem[] = [];
    const recordsByLevel = [record0, record1, record2, record3, record4];

    // Window title (always first)
    if (windowId && window && windowIdentifier) {
      items.push({
        id: windowId,
        label: String(window.window$_identifier || window.name || t("common.loading")),
        onClick: handleWindowTitleClick,
      });
    }

    // "New Record" special case
    if (isNewRecord()) {
      items.push({
        id: ROUTE_IDS.NEW_RECORD,
        label: t("breadcrumb.newRecord"),
      });
    }

    // One item per level that has a selected record with a resolved identifier
    for (let i = 0; i < MAX_BREADCRUMB_LEVELS; i++) {
      const tab = tabByLevel[i];
      if (!tab) break; // No tab at this level — deeper levels are also absent

      const recordId = recordIdByLevel[i];
      if (!recordId || recordId === NEW_RECORD_ID) {
        lastValidLabelsRef.current[i] = undefined;
        continue;
      }

      const rawLabel = recordsByLevel[i]?._identifier?.toString();
      if (rawLabel) lastValidLabelsRef.current[i] = rawLabel;
      const displayLabel = rawLabel ?? lastValidLabelsRef.current[i];
      if (!displayLabel) continue;

      const tabId = tab.id;
      const levelIndex = i;
      items.push({
        id: `level${i}-${tabId}`,
        label: displayLabel,
        onClick: () => {
          setFocus(tabId);
          if (!activeLevels.includes(levelIndex)) {
            setActiveLevel(levelIndex + 1, false);
          }
        },
      });
    }

    return items;
  }, [
    windowId,
    windowIdentifier,
    window,
    tabByLevel,
    recordIdByLevel,
    record0,
    record1,
    record2,
    record3,
    record4,
    isNewRecord,
    t,
    handleWindowTitleClick,
    setFocus,
    activeLevels,
    setActiveLevel,
  ]);

  const handleBackClick = useCallback(() => {
    const focusedTab = activeFocusId ? allTabsFormatted.find((t) => t.id === activeFocusId) : undefined;
    const tabLevel = focusedTab?.tabLevel ?? 0;
    const tabId = focusedTab?.id;

    if (tabId && windowIdentifier) {
      const formState = getTabFormState(windowIdentifier, tabId);
      if (formState?.mode === TAB_MODES.FORM) {
        clearTabFormState(windowIdentifier, tabId);
        clearSelectedRecord(windowIdentifier, tabId);
        graph.clearSelected(focusedTab);
        return;
      }
    }

    if (tabLevel === 0) {
      setAllWindowsInactive();
      return;
    }

    if (tabId && windowIdentifier) {
      clearSelectedRecord(windowIdentifier, tabId);

      const childIds =
        graph
          .getChildren(focusedTab)
          ?.filter((c) => c.window === focusedTab?.window)
          .map((c) => c.id) ?? [];
      if (childIds.length > 0) {
        clearChildrenSelections(windowIdentifier, childIds);
      }

      graph.clearSelected(focusedTab);
    }
  }, [
    activeFocusId,
    allTabsFormatted,
    windowIdentifier,
    getTabFormState,
    clearTabFormState,
    clearSelectedRecord,
    clearChildrenSelections,
    setAllWindowsInactive,
    graph,
  ]);

  const handleHomeClick = useCallback(() => {
    setAllWindowsInactive();
  }, [setAllWindowsInactive]);

  const windowMenuId = windowId ? menuIdByWindowId.get(windowId) : undefined;
  const isCurWindowFav = windowId ? favoriteWindowIds.has(windowId) : false;

  const handleFavToggle = useCallback(() => {
    if (windowMenuId && windowId) toggle(windowMenuId, windowId);
  }, [windowMenuId, windowId, toggle]);

  const favoriteButton = windowMenuId ? (
    <button
      type="button"
      onClick={handleFavToggle}
      className={`shrink-0 p-1 rounded transition-all ${
        isCurWindowFav ? "text-yellow-400" : `${IDLE_ICON_COLOR} hover:text-yellow-400`
      }`}
      title={isCurWindowFav ? t("common.removeFromFavorites") : t("common.addToFavorites")}
      data-testid="Breadcrumb__favorite_toggle">
      <StarIcon filled={isCurWindowFav} data-testid="StarIcon__50ef19" />
    </button>
  ) : undefined;

  return (
    <div className="flex items-center gap-1 w-full h-8">
      <Breadcrumb
        onHomeClick={handleHomeClick}
        onBackClick={handleBackClick}
        afterFirstItem={favoriteButton}
        labels={{
          breadcrumb: t("breadcrumb.label"),
          goBack: t("breadcrumb.goBack"),
          showHidden: t("breadcrumb.showHidden"),
        }}
        items={breadcrumbItems || []}
        data-testid="Breadcrumb__50ef19"
      />
    </div>
  );
};

export default AppBreadcrumb;
