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

import { act, render, waitFor } from "@testing-library/react";
import TabsProvider from "@/contexts/tabs";
import { useTabsStore } from "@/stores/tabsStore";
import { useWindowStore } from "@/stores/windowStore";

const BAR_WIDTH = 300;
const WINDOW_ID = "143";
const WINDOW_IDENTIFIER = `${WINDOW_ID}_1797341292818`;

/** Gives the tab strip a fixed visible width and a content width that grows with its tabs, as the browser does. */
const mockStripSize = (strip: HTMLElement, tabWidth: number) => {
  Object.defineProperty(strip, "clientWidth", { configurable: true, get: () => BAR_WIDTH });
  Object.defineProperty(strip, "scrollWidth", {
    configurable: true,
    get: () => Math.max(BAR_WIDTH, strip.children.length * tabWidth),
  });
};

/** The tab strip of `WindowTabs`, attached to the refs of the store like the real one. */
const TabStrip = () => {
  const { windowsContainerRef, containerRef } = useTabsStore.getState();
  return (
    <div ref={containerRef}>
      <div ref={windowsContainerRef} data-testid="strip" />
    </div>
  );
};

const addTab = (strip: HTMLElement) => {
  act(() => {
    strip.appendChild(document.createElement("div"));
  });
};

const scrollButtons = () => {
  const { showLeftScrollButton, showRightScrollButton, showRightMenuButton } = useTabsStore.getState();
  return { left: showLeftScrollButton, right: showRightScrollButton, menu: showRightMenuButton };
};

const renderProvider = () =>
  render(
    <TabsProvider>
      <TabStrip data-testid="TabStrip__test" />
    </TabsProvider>
  );

describe("TabsProvider", () => {
  beforeEach(() => {
    useWindowStore.setState({ windows: {} });
    useTabsStore.getState().setScrollButtonsState(false, false, false);
    useTabsStore.getState().tabRefs.current = {};
  });

  it("shows the scroll buttons when the opened tabs no longer fit, without the bar changing its width", async () => {
    const { getByTestId } = renderProvider();
    const strip = getByTestId("strip");
    mockStripSize(strip, 200);

    addTab(strip);
    expect(scrollButtons()).toEqual({ left: false, right: false, menu: false });

    addTab(strip);
    await waitFor(() => expect(scrollButtons()).toEqual({ left: false, right: true, menu: true }));
  });

  it("hides the scroll buttons again when closed tabs make the rest fit", async () => {
    const { getByTestId } = renderProvider();
    const strip = getByTestId("strip");
    mockStripSize(strip, 200);
    addTab(strip);
    addTab(strip);
    await waitFor(() => expect(scrollButtons().right).toBe(true));

    act(() => {
      strip.lastChild?.remove();
    });

    await waitFor(() => expect(scrollButtons()).toEqual({ left: false, right: false, menu: false }));
  });

  it("scrolls the tab of the active window into view, found by its window identifier", () => {
    const tab = document.createElement("div");
    tab.scrollIntoView = jest.fn();
    useTabsStore.getState().tabRefs.current = { [WINDOW_IDENTIFIER]: tab };
    useWindowStore.setState({
      windows: {
        [WINDOW_IDENTIFIER]: { windowId: WINDOW_ID, windowIdentifier: WINDOW_IDENTIFIER, isActive: true },
      } as never,
    });

    renderProvider();

    expect(tab.scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "nearest", inline: "center" });
  });
});

describe("tabsStore.setScrollButtonsState", () => {
  it("does not notify the tab bar when the buttons do not change", () => {
    useTabsStore.getState().setScrollButtonsState(true, false, true);
    const listener = jest.fn();
    const unsubscribe = useTabsStore.subscribe(listener);

    useTabsStore.getState().setScrollButtonsState(true, false, true);
    expect(listener).not.toHaveBeenCalled();

    useTabsStore.getState().setScrollButtonsState(false, false, false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
