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
import { useOpenExternalMenuEntry } from "@/hooks/useOpenExternalMenuEntry";
import { useOpenLegacyMenuEntry } from "@/hooks/useOpenLegacyMenuEntry";
import { useEntryCannotOpenNotice } from "@/hooks/useEntryUnavailableNotice";
import { useMenuProcessModalStore } from "@/stores/menuProcessModalStore";
import { useMetadataZustandStore } from "@/stores/metadataStore";
import { isExternalMenuEntry } from "@/utils/menu/externalMenuEntry";
import { type ExtendedMenu, MENU_CLICK_INTENT_KINDS, resolveMenuClickIntent } from "@/utils/menu/menuItemDispatch";
import { MENU_ITEM_TYPES } from "@/utils/menu/menuItemTypes";
import { PROCESS_TYPES } from "@/utils/processes/definition/constants";
import { getNewWindowIdentifier } from "@/utils/window/utils";
import { showWindow } from "@/utils/window/showWindow";

export interface OpenMenuEntryOptions {
  /** Called with the window id when a Window entry opens (e.g. the optimistic highlight of the menu). */
  onOpenWindow?: (windowId: string) => void;
}

/**
 * Returns the opener of a menu entry, shared by every place that opens entries (the menu, the recently
 * viewed entries of the sidebar and the Home widgets), so an entry opens the same way from all of them:
 * 1. External entries: their link, in a browser tab or in an in-app tab.
 * 2. Pick and Execute, Process Definition and Report and Process entries: the menu process modal.
 * 3. Entries served by Etendo Classic (Process / Form, ProcessManual / Report, View): their Classic page.
 * 4. Window entries: the window, with its metadata requested at once.
 *
 * When the entry cannot be opened (it lacks what it needs: a form address, a process URL, a link...), the
 * user is told so, with the same message in every place.
 *
 * @returns The opener; it returns true when it opened the entry.
 */
export const useOpenMenuEntry = ({ onOpenWindow }: OpenMenuEntryOptions = {}) => {
  const openExternalMenuEntry = useOpenExternalMenuEntry();
  const openLegacyMenuEntry = useOpenLegacyMenuEntry();
  const openProcessModal = useMenuProcessModalStore((s) => s.open);
  const loadWindowData = useMetadataZustandStore((s) => s.loadWindowData);
  const notifyCannotOpen = useEntryCannotOpenNotice();

  /** Opens the process modal of a process-like entry; false for any other entry. */
  const openProcessEntry = useCallback(
    (item: ExtendedMenu): boolean => {
      const intent = resolveMenuClickIntent(item);
      if (intent.kind === MENU_CLICK_INTENT_KINDS.PICK_AND_EXECUTE) {
        openProcessModal(intent.button, PROCESS_TYPES.PROCESS_DEFINITION);
        return true;
      }
      if (intent.kind === MENU_CLICK_INTENT_KINDS.PROCESS_DEFINITION) {
        openProcessModal(intent.button, intent.processType);
        return true;
      }
      return false;
    },
    [openProcessModal]
  );

  /** Opens a Window entry with the multi-window system; false for any other entry or without window. */
  const openWindowEntry = useCallback(
    (item: ExtendedMenu): boolean => {
      const { windowId } = item;
      if (item.type !== MENU_ITEM_TYPES.WINDOW || !windowId) return false;

      onOpenWindow?.(windowId);
      // Eager fetch: start metadata loading immediately on click
      loadWindowData(windowId).catch(() => {});
      showWindow({
        windowId,
        windowIdentifier: getNewWindowIdentifier(windowId),
        windowData: { title: item.name, initialized: true },
      });
      return true;
    },
    [loadWindowData, onOpenWindow]
  );

  const openEntry = useCallback(
    (item: ExtendedMenu): boolean => {
      if (isExternalMenuEntry(item)) return openExternalMenuEntry(item);
      return openProcessEntry(item) || openLegacyMenuEntry(item) || openWindowEntry(item);
    },
    [openExternalMenuEntry, openProcessEntry, openLegacyMenuEntry, openWindowEntry]
  );

  return useCallback(
    (item: ExtendedMenu): boolean => {
      const opened = openEntry(item);
      if (!opened) notifyCannotOpen();
      return opened;
    },
    [openEntry, notifyCannotOpen]
  );
};
