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

import { fireEvent, render, screen } from "@testing-library/react";
import MenuTabs from "@/components/NavigationTabs/MenuTabs";
import { useWindowStore } from "@/stores/windowStore";

jest.mock("@workspaceui/componentlibrary/src/components/Menu", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const SALES_ORDER_WINDOW_ID = "143";

jest.mock("@/hooks/useMetadataContext", () => ({
  useMetadataContext: () => ({ windowsData: { "143": { name: "Sales Order" } } }),
}));

/** Two copies of the same window: they share the window id and differ only by window identifier. */
const setOpenWindows = () => {
  useWindowStore.setState({
    windows: {
      "143_1": { windowId: SALES_ORDER_WINDOW_ID, windowIdentifier: "143_1", title: "", isActive: true },
      "143_2": { windowId: SALES_ORDER_WINDOW_ID, windowIdentifier: "143_2", title: "Sales Order 2", isActive: false },
    },
  } as never);
};

const renderMenu = (onSelect = jest.fn()) => {
  setOpenWindows();
  render(<MenuTabs anchorEl={document.body} onClose={jest.fn()} onSelect={onSelect} />);
  return onSelect;
};

describe("MenuTabs", () => {
  it("selects a window by its window identifier, not by the window id it shares with its copies", () => {
    const onSelect = renderMenu();

    fireEvent.click(screen.getByRole("button", { name: "Sales Order 2" }));

    expect(onSelect).toHaveBeenCalledWith("143_2");
  });

  it("lists every copy of a window, titled like the tabs of the bar", () => {
    renderMenu();

    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Sales Order" })).toBeInTheDocument();
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
  });
});
