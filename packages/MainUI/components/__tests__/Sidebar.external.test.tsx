/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License. You may obtain a copy of the License at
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

/**
 * Unit tests for the External (external link) branch of the Sidebar menu click dispatch.
 */

import { act, render } from "@testing-library/react";
import type { Menu } from "@workspaceui/api-client/src/api/types";
import Sidebar, { MENU_SEARCH_EMPTY_MESSAGE } from "../Sidebar";
import { useWindowStore } from "@/stores/windowStore";
import { notifyReportPopupBlocked, tryOpenReportPopup } from "@/utils/reportPopup";
import { preloadWindowViewSettings } from "@/utils/savedViews/defaultViews";
import { useMenuProcessModalStore } from "@/stores/menuProcessModalStore";
import { toast } from "sonner";

const FORM = "Form";
const mockOpenExternalMenuEntry = jest.fn();
let capturedOnClick: (item: Menu) => void = () => {};
let capturedOnItemHover: (item: Menu) => void = () => {};
let capturedNoResultsLabel: string | undefined;
/** Backend message catalog served to `getLabel`: unknown codes come back as themselves. */
let mockLabels: Record<string, string> = {};

jest.mock("@workspaceui/componentlibrary/src/components/Drawer/index", () => ({
  Drawer: ({
    onClick,
    onItemHover,
    noResultsLabel,
  }: {
    onClick: (item: Menu) => void;
    onItemHover: (item: Menu) => void;
    noResultsLabel?: string;
  }) => {
    capturedOnClick = onClick;
    capturedOnItemHover = onItemHover;
    capturedNoResultsLabel = noResultsLabel;
    return null;
  },
}));
jest.mock("@/utils/savedViews/defaultViews", () => ({
  preloadWindowViewSettings: jest.fn(),
  prefetchWindowViewSettings: jest.fn(),
}));

jest.mock("../ProcessModal/ProcessDefinitionModal", () => ({ __esModule: true, default: () => null }));
jest.mock("../Drawer/RecentlyViewed", () => ({ RecentlyViewed: () => null }));
jest.mock("@workspaceui/componentlibrary/src/components/Version", () => ({ __esModule: true, default: () => null }));
jest.mock("@/hooks/useOpenExternalMenuEntry", () => ({
  useOpenExternalMenuEntry: () => mockOpenExternalMenuEntry,
}));
jest.mock("@/hooks/useMenu", () => ({ useMenu: () => [] }));
jest.mock("../../hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("../../hooks/useMenuTranslation", () => ({ useMenuTranslation: () => ({ translateMenuItem: jest.fn() }) }));
jest.mock("../../hooks/useExpandedMenuItems", () => ({
  useExpandedMenuItems: () => ({ expandedItems: new Set(), setExpandedItems: jest.fn() }),
}));
jest.mock("@/contexts/language", () => ({
  useLanguage: () => ({
    language: "en_US",
    prevLanguage: "en_US",
    getLabel: (code: string) => mockLabels[code] ?? code,
  }),
}));
jest.mock("../../contexts/RuntimeConfigContext", () => ({ useRuntimeConfig: () => ({ config: {} }) }));
jest.mock("@/stores/metadataStore", () => ({
  useMetadataZustandStore: (selector: (state: unknown) => unknown) =>
    selector({ loadWindowData: jest.fn().mockResolvedValue({}), prefetchWindowData: jest.fn() }),
}));

jest.mock("sonner", () => ({ toast: { warning: jest.fn() } }));
jest.mock("@/utils/reportPopup", () => ({ tryOpenReportPopup: jest.fn(), notifyReportPopupBlocked: jest.fn() }));

const buildReportItem = (isModalProcess: boolean): Menu => ({
  id: "MENU_REPORT",
  name: "Report",
  type: "Report",
  processUrl: "/ad_reports/Report.html",
  isModalProcess,
});

/** Runs the retry handed to the blocked-popup notice. */
const retryBlockedPopup = () => jest.mocked(notifyReportPopupBlocked).mock.calls[0][0]();

const clickMenuItem = (item: Menu) => {
  render(<Sidebar />);
  act(() => capturedOnClick(item));
};

describe("Sidebar empty search message", () => {
  beforeEach(() => {
    mockLabels = {};
  });

  it("hands the Drawer the Quick Launch message of the backend catalog", () => {
    mockLabels = { [MENU_SEARCH_EMPTY_MESSAGE]: "No items to show." };

    render(<Sidebar />);

    expect(capturedNoResultsLabel).toBe("No items to show.");
  });

  it("falls back to the local translation when the catalog lacks the message", () => {
    render(<Sidebar />);

    expect(capturedNoResultsLabel).toBe("drawer.noResults");
  });
});

describe("Sidebar menu click dispatch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOpenExternalMenuEntry.mockReturnValue(true);
    useWindowStore.getState().cleanState();
    useMenuProcessModalStore.getState().close();
  });

  it("opens process-like entries in the menu process modal shared with the Home widgets (ETC-85)", () => {
    clickMenuItem({ id: "MENU_PD", name: "Valued Stock Report", type: "ProcessDefinition" });

    expect(useMenuProcessModalStore.getState()).toMatchObject({
      isOpen: true,
      button: expect.objectContaining({ id: "MENU_PD" }),
    });
    expect(useWindowStore.getState().windows).toEqual({});
  });

  it("tells the user when an entry cannot be opened (ETC-85)", () => {
    clickMenuItem({ id: "MENU_FORM", name: FORM, type: FORM, formId: "UNKNOWN" });

    expect(toast.warning).toHaveBeenCalledWith("drawer.entryCannotBeOpened");
  });

  it("delegates External entries to the external link opener", () => {
    const item: Menu = {
      id: "A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6",
      name: "TEST External",
      type: "External",
      url: "example.com",
    };

    clickMenuItem(item);

    expect(mockOpenExternalMenuEntry).toHaveBeenCalledWith(item);
    expect(useWindowStore.getState().windows).toEqual({});
  });

  describe("Classic ProcessManual / Report entries", () => {
    let openSpy: jest.SpyInstance;

    beforeEach(() => {
      openSpy = jest.spyOn(window, "open").mockReturnValue({} as Window);
    });

    afterEach(() => {
      openSpy.mockRestore();
    });

    it("opens modal processes in a popup", () => {
      jest.mocked(tryOpenReportPopup).mockReturnValue(true);

      clickMenuItem(buildReportItem(true));

      expect(tryOpenReportPopup).toHaveBeenCalledTimes(1);
      expect(notifyReportPopupBlocked).not.toHaveBeenCalled();
      expect(openSpy).not.toHaveBeenCalled();
    });

    it("offers a manual retry when the modal popup is blocked", () => {
      jest.mocked(tryOpenReportPopup).mockReturnValue(false);

      clickMenuItem(buildReportItem(true));
      retryBlockedPopup();

      expect(tryOpenReportPopup).toHaveBeenCalledTimes(2);
    });

    it("opens non-modal processes in a new tab", () => {
      clickMenuItem(buildReportItem(false));

      expect(openSpy).toHaveBeenCalledWith(expect.any(String), "_blank");
      expect(notifyReportPopupBlocked).not.toHaveBeenCalled();
    });

    it("offers a manual retry when the new tab is blocked", () => {
      openSpy.mockReturnValue(null);

      clickMenuItem(buildReportItem(false));
      retryBlockedPopup();

      expect(openSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe("Classic Form entries", () => {
    let openSpy: jest.SpyInstance;
    const formItem: Menu = {
      id: "MENU_FORM",
      name: FORM,
      type: FORM,
      formId: "F1",
      formUrl: "/ad_forms/Form.html",
    };
    const processItem: Menu = { id: "MENU_PROC", name: "Process", type: "Process", processId: "P1" };

    beforeEach(() => {
      openSpy = jest.spyOn(window, "open").mockReturnValue({ closed: false } as Window);
    });

    afterEach(() => {
      openSpy.mockRestore();
    });

    it("opens a form in its popup, without any notice, when popups are allowed", () => {
      clickMenuItem(formItem);

      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy).toHaveBeenCalledWith(
        expect.stringContaining("/ad_forms/Form.html"),
        "Test",
        "width=950,height=700"
      );
      expect(notifyReportPopupBlocked).not.toHaveBeenCalled();
    });

    it.each([
      ["no window is returned", null],
      ["the window is closed at once", { closed: true } as Window],
    ])("shows the popup blocked notice when %s", (_label, popup) => {
      openSpy.mockReturnValue(popup);

      clickMenuItem(formItem);

      expect(notifyReportPopupBlocked).toHaveBeenCalledWith(expect.any(Function), {
        title: "drawer.legacyWindowPopupBlocked",
        openLabel: "drawer.openLegacyWindow",
      });
    });

    it("opens the same form again from the manual action", () => {
      openSpy.mockReturnValueOnce(null);

      clickMenuItem(formItem);
      const firstUrl = openSpy.mock.calls[0][0];
      retryBlockedPopup();

      expect(openSpy).toHaveBeenCalledTimes(2);
      expect(openSpy.mock.calls[1]).toEqual([firstUrl, "Test", "width=950,height=700"]);
    });

    it("leaves Report and Process entries to their own modal", () => {
      clickMenuItem(processItem);

      expect(openSpy).not.toHaveBeenCalled();
      expect(notifyReportPopupBlocked).not.toHaveBeenCalled();
    });
  });

  it("keeps opening Window entries as windows", () => {
    clickMenuItem({ id: "MENU_WIN", name: "Sales Order", type: "Window", windowId: "143" });

    expect(mockOpenExternalMenuEntry).not.toHaveBeenCalled();
    const [opened] = Object.values(useWindowStore.getState().windows);
    expect(opened).toMatchObject({ windowId: "143", title: "Sales Order", isActive: true });
  });
});

describe("Sidebar menu hover", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => jest.useRealTimers());

  it("loads the saved views and stored columns of a window once the pointer rests on its entry", () => {
    render(<Sidebar />);

    act(() => capturedOnItemHover({ id: "MENU_SO", name: "Sales Order", type: "Window", windowId: "143" }));
    expect(preloadWindowViewSettings).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(150);
    });

    expect(preloadWindowViewSettings).toHaveBeenCalledWith("143");
  });
});
