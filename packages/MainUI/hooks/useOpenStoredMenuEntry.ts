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

import { useCallback } from "react";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import { useEntryUnavailableNotice } from "@/hooks/useEntryUnavailableNotice";
import { useMenuTranslation } from "@/hooks/useMenuTranslation";
import { useOpenMenuEntry } from "@/hooks/useOpenMenuEntry";
import { useRecentItemsStore } from "@/stores/recentItemsStore";
import type { ExtendedMenu } from "@/utils/menu/menuItemDispatch";
import { findStoredMenuEntry, isStoredMenuEntryAvailable } from "@/utils/menu/menuAvailability";
import { toRecentItem } from "@/utils/recentItems";

/**
 * Returns the opener of the entries stored outside the menu (the Home widgets of recently viewed entries and
 * favorites), so they open as from the menu:
 * - an entry the role's menu no longer has is not opened: the user is told so and `onUnavailable` runs (ETP-6431);
 * - otherwise the live menu entry (the stored one while the menu is not loaded) opens with the shared opener;
 * - an opened entry moves to the front of the recently viewed entries, as when it is opened from the menu.
 */
export const useOpenStoredMenuEntry = () => {
  const openMenuEntry = useOpenMenuEntry();
  const addRecentItem = useRecentItemsStore((s) => s.add);
  const notifyEntryUnavailable = useEntryUnavailableNotice();
  const { translateMenuItem } = useMenuTranslation();

  return useCallback(
    (entry: ExtendedMenu, onUnavailable?: () => void) => {
      // The menu may have changed since the list was drawn: never open an entry the role can no longer open.
      const menu = Metadata.getCachedMenu();
      if (!isStoredMenuEntryAvailable(menu, entry)) {
        notifyEntryUnavailable();
        onUnavailable?.();
        return;
      }

      // Prefer the live menu entry, so what changed since the visit (a URL, a form address...) is honored.
      const liveEntry = findStoredMenuEntry(menu, entry);
      const opened = openMenuEntry(liveEntry ?? entry);
      if (opened && liveEntry) {
        void addRecentItem(toRecentItem(liveEntry, translateMenuItem));
      }
    },
    [openMenuEntry, addRecentItem, notifyEntryUnavailable, translateMenuItem]
  );
};
