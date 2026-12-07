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

import { useCallback, useMemo } from "react";
import type { RecentItem } from "@workspaceui/componentlibrary/src/components/Drawer/types";
import { useTranslation } from "@/hooks/useTranslation";
import { useUserStore } from "@/stores/userStore";
import { useRecentItemsStore } from "@/stores/recentItemsStore";
import { MENU_ITEM_TYPES } from "@/utils/menu/menuItemTypes";
import { usePrefetchWindowOnHover } from "@/hooks/usePrefetchWindowOnHover";
import { useLiveMenu } from "@/hooks/useLiveMenu";
import { useOpenStoredMenuEntry } from "@/hooks/useOpenStoredMenuEntry";
import { isStoredMenuEntryAvailable } from "@/utils/menu/menuAvailability";
import { WIDGET_CHIP_CLASSES, WIDGET_EMPTY_TEXT_CLASSES } from "./chipClasses";

export default function RecentlyViewedRenderer() {
  const { t } = useTranslation();
  const currentRole = useUserStore((s) => s.currentRole);
  const recentItems = useRecentItemsStore((s) => s.items);
  const openStoredMenuEntry = useOpenStoredMenuEntry();
  const prefetchOnHover = usePrefetchWindowOnHover();

  const removeRecentItem = useRecentItemsStore((s) => s.remove);
  const menu = useLiveMenu();

  // Entries the role's menu no longer has are not offered (ETP-6431).
  const items = useMemo(
    () => (currentRole?.id ? recentItems.filter((item) => isStoredMenuEntryAvailable(menu, item)) : []),
    [currentRole?.id, recentItems, menu]
  );

  /** Opens the entry as the menu does; an entry the role can no longer open is dropped from the list. */
  const handleClick = useCallback(
    (item: RecentItem) => openStoredMenuEntry(item, () => removeRecentItem(item.id)),
    [openStoredMenuEntry, removeRecentItem]
  );

  /** Only windows are prefetched: the id of any other entry is a menu id, not a window. */
  const prefetchWindow = useCallback(
    (item: RecentItem) => {
      if (item.type === MENU_ITEM_TYPES.WINDOW) prefetchOnHover(item.windowId);
    },
    [prefetchOnHover]
  );

  if (items.length === 0) {
    return (
      <p className={WIDGET_EMPTY_TEXT_CLASSES} data-testid="RecentlyViewedRenderer__empty">
        {t("dashboard.recentlyViewed.empty")}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap gap-2" data-testid="RecentlyViewedRenderer__list">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => handleClick(item)}
          onMouseEnter={() => prefetchWindow(item)}
          onFocus={() => prefetchWindow(item)}
          className={WIDGET_CHIP_CLASSES}
          title={item.name}
          data-testid={`RecentlyViewedRenderer__item_${item.id}`}>
          {item.name}
        </button>
      ))}
    </div>
  );
}
