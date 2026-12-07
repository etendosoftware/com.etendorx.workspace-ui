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

import { renderHook } from "@testing-library/react";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import type { Menu } from "@workspaceui/api-client/src/api/types";
import { useOpenStoredMenuEntry } from "../useOpenStoredMenuEntry";
import { useRecentItemsStore } from "@/stores/recentItemsStore";
import type { ExtendedMenu } from "@/utils/menu/menuItemDispatch";

const PROCESS_MENU_ID = "MENU_PROC";
const TRANSLATED_NAME = "Informe de stock valorado";

const mockOpenMenuEntry = jest.fn();
const mockNotifyEntryUnavailable = jest.fn();
const mockAddRecentItem = jest.fn();

jest.mock("@workspaceui/api-client/src/api/metadata", () => ({ Metadata: { getCachedMenu: jest.fn() } }));
jest.mock("@/hooks/useOpenMenuEntry", () => ({ useOpenMenuEntry: () => mockOpenMenuEntry }));
jest.mock("@/hooks/useEntryUnavailableNotice", () => ({ useEntryUnavailableNotice: () => mockNotifyEntryUnavailable }));
jest.mock("@/hooks/useMenuTranslation", () => ({
  useMenuTranslation: () => ({ translateMenuItem: () => TRANSLATED_NAME }),
}));

// Stored entry of "Valued Stock Report": a Process Definition, as the recent items keep it.
const storedEntry: ExtendedMenu = {
  id: PROCESS_MENU_ID,
  name: "Valued Stock Report",
  windowId: PROCESS_MENU_ID,
  type: "ProcessDefinition",
};
const liveEntry: Menu = { ...storedEntry, processDefinitionId: "PD1", windowId: undefined };

/** Opens the stored entry with the hook. */
const openStoredEntry = (onUnavailable?: () => void) =>
  renderHook(() => useOpenStoredMenuEntry()).result.current(storedEntry, onUnavailable);

describe("useOpenStoredMenuEntry (ETC-85)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOpenMenuEntry.mockReturnValue(true);
    useRecentItemsStore.setState({ add: mockAddRecentItem });
  });

  it("opens the live menu entry and moves it to the front of the recent entries", () => {
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([liveEntry]);

    openStoredEntry();

    expect(mockOpenMenuEntry).toHaveBeenCalledWith(liveEntry);
    expect(mockAddRecentItem).toHaveBeenCalledWith(
      expect.objectContaining({ id: PROCESS_MENU_ID, name: TRANSLATED_NAME, processDefinitionId: "PD1" })
    );
  });

  it("opens the stored entry while the menu is not loaded, without touching the recent entries", () => {
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([]);

    openStoredEntry();

    expect(mockOpenMenuEntry).toHaveBeenCalledWith(storedEntry);
    expect(mockAddRecentItem).not.toHaveBeenCalled();
  });

  it("does not move the entry to the front when it could not be opened", () => {
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([liveEntry]);
    mockOpenMenuEntry.mockReturnValue(false);

    openStoredEntry();

    expect(mockAddRecentItem).not.toHaveBeenCalled();
  });

  it("tells the user and opens nothing when the role's menu no longer has the entry (ETP-6431)", () => {
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([{ ...liveEntry, id: "OTHER" }]);
    const onUnavailable = jest.fn();

    openStoredEntry(onUnavailable);

    expect(mockNotifyEntryUnavailable).toHaveBeenCalledTimes(1);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(mockOpenMenuEntry).not.toHaveBeenCalled();
  });

  it("does not require the unavailable callback", () => {
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([{ ...liveEntry, id: "OTHER" }]);

    expect(() => openStoredEntry()).not.toThrow();
    expect(mockNotifyEntryUnavailable).toHaveBeenCalledTimes(1);
  });
});
