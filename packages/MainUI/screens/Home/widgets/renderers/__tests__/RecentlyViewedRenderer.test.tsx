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

import { fireEvent, render, screen } from "@testing-library/react";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import type { RecentItem } from "@workspaceui/componentlibrary/src/components/Drawer/types";
import RecentlyViewedRenderer from "@/screens/Home/widgets/renderers/RecentlyViewedRenderer";
import { useRecentItemsStore } from "@/stores/recentItemsStore";
import { ROLE_ID, setUserSession } from "@/test-utils/recentItems";

const WINDOW_ID = "143";
const WINDOW_MENU_ID = "MENU_WIN";
const PROCESS_MENU_ID = "MENUPROC";
const EMPTY_TEST_ID = "RecentlyViewedRenderer__empty";

const mockOpenStoredMenuEntry = jest.fn();
const mockPrefetchOnHover = jest.fn();

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock("@/hooks/useOpenStoredMenuEntry", () => ({
  useOpenStoredMenuEntry: () => mockOpenStoredMenuEntry,
}));

jest.mock("@/hooks/usePrefetchWindowOnHover", () => ({
  usePrefetchWindowOnHover: () => mockPrefetchOnHover,
}));

jest.mock("@workspaceui/api-client/src/api/metadata", () => ({
  Metadata: { getCachedMenu: jest.fn() },
}));

jest.mock("@/hooks/useLiveMenu", () => ({
  useLiveMenu: () => jest.requireMock("@workspaceui/api-client/src/api/metadata").Metadata.getCachedMenu(),
}));

const windowItem: RecentItem = { id: WINDOW_MENU_ID, name: "Sales Order", windowId: WINDOW_ID, type: "Window" };
// Valued Stock Report: a Process Definition, opened in the menu process modal (ETC-85).
const processItem: RecentItem = {
  id: PROCESS_MENU_ID,
  name: "Valued Stock Report",
  windowId: PROCESS_MENU_ID,
  type: "ProcessDefinition",
};

const getItem = (id: string) => screen.getByTestId(`RecentlyViewedRenderer__item_${id}`);

describe("RecentlyViewedRenderer", () => {
  const remove = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useRecentItemsStore.setState({ items: [windowItem, processItem], remove });
    setUserSession(ROLE_ID);
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([]);
  });

  it("shows the empty message when there are no recent items", () => {
    useRecentItemsStore.setState({ items: [] });
    render(<RecentlyViewedRenderer />);

    expect(screen.getByTestId(EMPTY_TEST_ID)).toBeInTheDocument();
  });

  it("shows the empty message while there is no role", () => {
    setUserSession(undefined);
    render(<RecentlyViewedRenderer />);

    expect(screen.getByTestId(EMPTY_TEST_ID)).toBeInTheDocument();
  });

  it("offers only the entries of the role's menu (ETP-6431)", () => {
    jest.mocked(Metadata.getCachedMenu).mockReturnValue([{ ...windowItem }]);
    render(<RecentlyViewedRenderer />);

    expect(getItem(WINDOW_MENU_ID)).toBeInTheDocument();
    expect(screen.queryByTestId(`RecentlyViewedRenderer__item_${PROCESS_MENU_ID}`)).not.toBeInTheDocument();
  });

  it.each([
    ["a window", windowItem],
    ["a process opened in the process modal", processItem],
  ])("opens %s as the menu does", (_label, item) => {
    render(<RecentlyViewedRenderer />);

    fireEvent.click(getItem(item.id));

    expect(mockOpenStoredMenuEntry).toHaveBeenCalledWith(item, expect.any(Function));
  });

  it("drops the entry from the list when the role can no longer open it", () => {
    render(<RecentlyViewedRenderer />);
    fireEvent.click(getItem(PROCESS_MENU_ID));

    const onUnavailable = mockOpenStoredMenuEntry.mock.calls[0][1];
    onUnavailable();

    expect(remove).toHaveBeenCalledWith(PROCESS_MENU_ID);
  });

  it("prefetches only window entries when hovered or focused", () => {
    render(<RecentlyViewedRenderer />);

    fireEvent.mouseEnter(getItem(WINDOW_MENU_ID));
    fireEvent.focus(getItem(WINDOW_MENU_ID));
    fireEvent.mouseEnter(getItem(PROCESS_MENU_ID));
    fireEvent.focus(getItem(PROCESS_MENU_ID));

    expect(mockPrefetchOnHover).toHaveBeenCalledTimes(2);
    expect(mockPrefetchOnHover).toHaveBeenCalledWith(WINDOW_ID);
  });
});
