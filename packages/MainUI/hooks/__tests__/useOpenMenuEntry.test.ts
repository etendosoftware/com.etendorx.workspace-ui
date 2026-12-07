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
import { WindowType } from "@workspaceui/api-client/src/api/types";
import { type OpenMenuEntryOptions, useOpenMenuEntry } from "../useOpenMenuEntry";
import { useMenuProcessModalStore } from "@/stores/menuProcessModalStore";
import type { ExtendedMenu } from "@/utils/menu/menuItemDispatch";
import { PROCESS_TYPES } from "@/utils/processes/definition/constants";
import { showWindow } from "@/utils/window/showWindow";

const WINDOW_ID = "143";
const MENU_ID = "MENU_ID";
const WINDOW = "Window";

const mockOpenExternal = jest.fn();
const mockOpenLegacy = jest.fn();
const mockNotifyCannotOpen = jest.fn();
const mockLoadWindowData = jest.fn();

jest.mock("@/hooks/useOpenExternalMenuEntry", () => ({ useOpenExternalMenuEntry: () => mockOpenExternal }));
jest.mock("@/hooks/useOpenLegacyMenuEntry", () => ({ useOpenLegacyMenuEntry: () => mockOpenLegacy }));
jest.mock("@/hooks/useEntryUnavailableNotice", () => ({ useEntryCannotOpenNotice: () => mockNotifyCannotOpen }));
jest.mock("@/stores/metadataStore", () => ({
  useMetadataZustandStore: (selector: (state: unknown) => unknown) => selector({ loadWindowData: mockLoadWindowData }),
}));
jest.mock("@/utils/window/showWindow", () => ({ showWindow: jest.fn() }));
jest.mock("@/utils/window/utils", () => ({ getNewWindowIdentifier: (windowId: string) => `${windowId}_1` }));

const buildEntry = (overrides: Partial<ExtendedMenu>): ExtendedMenu => ({ id: MENU_ID, name: "Entry", ...overrides });

/** Opens the entry with the hook and returns what the opener answered. */
const openEntry = (item: ExtendedMenu, options?: OpenMenuEntryOptions): boolean =>
  renderHook(() => useOpenMenuEntry(options)).result.current(item);

const getModalState = () => useMenuProcessModalStore.getState();

describe("useOpenMenuEntry (ETC-85)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOpenLegacy.mockReturnValue(false);
    mockLoadWindowData.mockResolvedValue({});
    useMenuProcessModalStore.getState().close();
  });

  describe("External entries", () => {
    const external = buildEntry({ type: "External", url: "example.com" });

    it("opens them with the external link opener", () => {
      mockOpenExternal.mockReturnValue(true);

      expect(openEntry(external)).toBe(true);
      expect(mockOpenExternal).toHaveBeenCalledWith(external);
      expect(mockNotifyCannotOpen).not.toHaveBeenCalled();
    });

    it("tells the user when the link cannot be opened", () => {
      mockOpenExternal.mockReturnValue(false);

      expect(openEntry(external)).toBe(false);
      expect(mockNotifyCannotOpen).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ["Process Definition", { type: "ProcessDefinition", processDefinitionId: "PD1" }, PROCESS_TYPES.PROCESS_DEFINITION],
    ["Report and Process", { type: "Process", processId: "P1" }, PROCESS_TYPES.REPORT_AND_PROCESS],
    [
      "Pick and Execute",
      { type: "ProcessDefinition", processDefinitionId: "PD2", windowType: WindowType.PICK_AND_EXECUTE },
      PROCESS_TYPES.PROCESS_DEFINITION,
    ],
  ] as const)("opens %s entries in the menu process modal", (_label, overrides, processType) => {
    expect(openEntry(buildEntry(overrides))).toBe(true);

    expect(getModalState()).toMatchObject({
      isOpen: true,
      processType,
      button: expect.objectContaining({ id: MENU_ID }),
    });
    expect(mockOpenLegacy).not.toHaveBeenCalled();
    expect(showWindow).not.toHaveBeenCalled();
  });

  it("opens the entries served by Etendo Classic with the legacy opener", () => {
    mockOpenLegacy.mockReturnValue(true);
    const form = buildEntry({ type: "Form", formId: "F1", formUrl: "/ad_forms/Form.html" });

    expect(openEntry(form)).toBe(true);
    expect(mockOpenLegacy).toHaveBeenCalledWith(form);
    expect(showWindow).not.toHaveBeenCalled();
    expect(mockNotifyCannotOpen).not.toHaveBeenCalled();
  });

  it("opens Window entries, loading their metadata at once and reporting the window", () => {
    const onOpenWindow = jest.fn();

    expect(openEntry(buildEntry({ type: WINDOW, windowId: WINDOW_ID, name: "Sales Order" }), { onOpenWindow })).toBe(
      true
    );

    expect(onOpenWindow).toHaveBeenCalledWith(WINDOW_ID);
    expect(mockLoadWindowData).toHaveBeenCalledWith(WINDOW_ID);
    expect(showWindow).toHaveBeenCalledWith({
      windowId: WINDOW_ID,
      windowIdentifier: `${WINDOW_ID}_1`,
      windowData: { title: "Sales Order", initialized: true },
    });
  });

  it("keeps the window opening when its metadata request fails", () => {
    mockLoadWindowData.mockRejectedValue(new Error("offline"));

    expect(openEntry(buildEntry({ type: WINDOW, windowId: WINDOW_ID }))).toBe(true);
    expect(showWindow).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a form without address", { type: "Form", formId: "UNKNOWN" }],
    ["a window without window", { type: WINDOW }],
    ["an unknown type", { type: "Unknown" }],
  ])("tells the user, and opens nothing, for %s", (_label, overrides) => {
    expect(openEntry(buildEntry(overrides))).toBe(false);

    expect(mockNotifyCannotOpen).toHaveBeenCalledTimes(1);
    expect(showWindow).not.toHaveBeenCalled();
    expect(getModalState().isOpen).toBe(false);
  });
});
