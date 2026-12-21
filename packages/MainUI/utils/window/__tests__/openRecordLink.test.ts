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

import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import { WindowAccessDeniedError } from "@workspaceui/api-client/src/api/errors";
import { BUSINESS_PARTNER_TAB_ID as TAB_ID, RECORD_A } from "@/utils/testUtils/serverMessages";
import { FORM_MODES, NEW_RECORD_ID } from "@/utils/url/constants";
import { openRecordLink, RECORD_LINK_RESULT } from "../openRecordLink";
import { recordExists } from "../recordExists";
import { buildRecordWindowData } from "../recordWindowData";
import { showWindow } from "../showWindow";

jest.mock("@workspaceui/api-client/src/api/metadata", () => ({
  Metadata: { getTab: jest.fn(), getWindow: jest.fn() },
}));
jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn() } }));
jest.mock("../recordExists", () => ({ recordExists: jest.fn() }));
jest.mock("../recordWindowData", () => ({ buildRecordWindowData: jest.fn() }));
jest.mock("../showWindow", () => ({ showWindow: jest.fn() }));

const WINDOW_ID = "123";
const TITLE = "Business Partner";
const WINDOW_DATA = { title: TITLE };
const tab = { id: TAB_ID, window: WINDOW_ID, window$_identifier: TITLE, title: "Header", tabLevel: 0 };

describe("openRecordLink", () => {
  const onBeforeOpen = jest.fn();
  const open = (recordId?: string, tabId = TAB_ID) => openRecordLink({ tabId, recordId }, onBeforeOpen);

  const expectNotOpened = () => {
    expect(onBeforeOpen).not.toHaveBeenCalled();
    expect(showWindow).not.toHaveBeenCalled();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (Metadata.getTab as jest.Mock).mockResolvedValue(tab);
    (Metadata.getWindow as jest.Mock).mockResolvedValue({ tabs: [tab] });
    (recordExists as jest.Mock).mockResolvedValue(true);
    (buildRecordWindowData as jest.Mock).mockResolvedValue(WINDOW_DATA);
  });

  it("opens the window on the record, after the callback", async () => {
    expect(await open(RECORD_A)).toBe(RECORD_LINK_RESULT.OPENED);

    expect(buildRecordWindowData).toHaveBeenCalledWith(
      expect.objectContaining({ windowId: WINDOW_ID, tabId: TAB_ID, recordId: RECORD_A, title: TITLE })
    );
    expect(showWindow).toHaveBeenCalledWith(expect.objectContaining({ windowId: WINDOW_ID, windowData: WINDOW_DATA }));
    expect(onBeforeOpen.mock.invocationCallOrder[0]).toBeLessThan(
      (showWindow as jest.Mock).mock.invocationCallOrder[0]
    );
  });

  it("marks only the tab of the record when the link asks for the full list", async () => {
    const parentTabState = { initializedWithDirectLink: true };
    const tabState = { initializedWithDirectLink: true, selectedRecord: RECORD_A };
    (buildRecordWindowData as jest.Mock).mockResolvedValue({
      ...WINDOW_DATA,
      tabs: { parent: parentTabState, [TAB_ID]: tabState },
    });

    await openRecordLink({ tabId: TAB_ID, recordId: RECORD_A, opensFullList: true });

    const { windowData } = (showWindow as jest.Mock).mock.calls[0][0];
    expect(windowData.title).toBe(TITLE);
    expect(windowData.tabs).toEqual({
      parent: parentTabState,
      [TAB_ID]: { ...tabState, table: {}, initializedWithDirectLink: false, opensFullList: true },
    });
  });

  it("opens the grid of the tab when the link has no record", async () => {
    (Metadata.getWindow as jest.Mock).mockResolvedValue({ tabs: [{ ...tab, window$_identifier: undefined }] });

    expect(await open()).toBe(RECORD_LINK_RESULT.OPENED);

    expect(recordExists).not.toHaveBeenCalled();
    const { windowData } = (showWindow as jest.Mock).mock.calls[0][0];
    expect(windowData.title).toBe(tab.title);
    expect(Object.keys(windowData.tabs)).toEqual([TAB_ID]);
    // The grid applies the default filter of the tab, as from the menu
    expect(windowData.tabs[TAB_ID].table.isImplicitFilterApplied).toBeUndefined();
  });

  it("filters only the grid of the tab with the criteria of the link", async () => {
    const criteria = { fieldName: "name", operator: "iEquals", value: "A" };
    const recordTabs = { parent: { table: {} }, [TAB_ID]: { table: { filters: [] } } };
    (buildRecordWindowData as jest.Mock).mockResolvedValue({ ...WINDOW_DATA, tabs: recordTabs });

    await openRecordLink({ tabId: TAB_ID, criteria: JSON.stringify(criteria) });
    await openRecordLink({ tabId: TAB_ID, recordId: RECORD_A, criteria });

    const [gridTabs, formTabs] = (showWindow as jest.Mock).mock.calls.map(([{ windowData }]) => windowData.tabs);
    expect(gridTabs[TAB_ID].table.linkCriteria).toEqual(criteria);
    expect(formTabs[TAB_ID].table).toEqual({ filters: [], linkCriteria: criteria });
    expect(formTabs.parent).toEqual({ table: {} });
  });

  it("opens a new record of the top tab, whatever tab and record the link has", async () => {
    const lineTab = { ...tab, id: "222", tabLevel: 1 };
    (Metadata.getTab as jest.Mock).mockResolvedValue(lineTab);
    (Metadata.getWindow as jest.Mock).mockResolvedValue({ tabs: [lineTab, tab] });

    const target = { tabId: lineTab.id, recordId: RECORD_A, opensNewRecord: true };
    expect(await openRecordLink(target)).toBe(RECORD_LINK_RESULT.OPENED);

    expect(recordExists).not.toHaveBeenCalled();
    const { windowData } = (showWindow as jest.Mock).mock.calls[0][0];
    expect(Object.keys(windowData.tabs)).toEqual([TAB_ID]);
    expect(windowData.tabs[TAB_ID].form).toMatchObject({ recordId: NEW_RECORD_ID, formMode: FORM_MODES.NEW });
  });

  it("opens nothing new in a window without access", async () => {
    (Metadata.getWindow as jest.Mock).mockRejectedValue(new WindowAccessDeniedError(WINDOW_ID, 403));

    const target = { tabId: TAB_ID, opensNewRecord: true };
    expect(await openRecordLink(target, onBeforeOpen)).toBe(RECORD_LINK_RESULT.NO_ACCESS);
    expectNotOpened();
  });

  it("does not open a window the role cannot access", async () => {
    (Metadata.getWindow as jest.Mock).mockRejectedValue(new WindowAccessDeniedError(WINDOW_ID, 403));

    expect(await open(RECORD_A)).toBe(RECORD_LINK_RESULT.NO_ACCESS);
    expectNotOpened();
  });

  it("does not open a tab the role cannot access", async () => {
    (Metadata.getWindow as jest.Mock).mockResolvedValue({ tabs: [] });

    expect(await open(RECORD_A)).toBe(RECORD_LINK_RESULT.NO_ACCESS);
    expectNotOpened();
  });

  it.each([
    ["tab", "../window/1", RECORD_A],
    ["tab", "", RECORD_A],
    ["record", TAB_ID, "%s"],
  ])("requests nothing for an invalid %s id", async (_case, tabId, recordId) => {
    expect(await open(recordId, tabId)).toBe(RECORD_LINK_RESULT.NOT_FOUND);
    expect(Metadata.getTab).not.toHaveBeenCalled();
    expectNotOpened();
  });

  it("reports a tab that does not exist", async () => {
    (Metadata.getTab as jest.Mock).mockResolvedValue({ error: "Tab not found" });

    expect(await open(RECORD_A)).toBe(RECORD_LINK_RESULT.NOT_FOUND);
    expectNotOpened();
  });

  it("reports a record that does not exist", async () => {
    (recordExists as jest.Mock).mockResolvedValue(false);

    expect(await open(RECORD_A)).toBe(RECORD_LINK_RESULT.NOT_FOUND);
    expectNotOpened();
  });

  it("reports a request that fails", async () => {
    (Metadata.getTab as jest.Mock).mockRejectedValue(new Error("Network"));

    expect(await open(RECORD_A)).toBe(RECORD_LINK_RESULT.NOT_FOUND);
    expectNotOpened();
  });
});
