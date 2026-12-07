import type { EntityData } from "@workspaceui/api-client/src/api/types";
import {
  buildLaunchingView,
  createViewProxy,
  type LaunchingTab,
  type MessageBarHandle,
  type ViewProxy,
} from "../scriptProxies";
import { call, makeController, makeFormHandle, makeViewController } from "../test-utils/scriptProxyFixtures";

const SELECTED = [{ id: "R-1" }, { id: "R-2" }] as EntityData[];
const CONTEXT = { inpTabId: "T-1", C_BPartner_ID: "BP-1" };

const makeLaunchingTab = (): LaunchingTab => ({
  sourceView: { id: "T-1", name: "Payment Plan", getContextInfo: () => CONTEXT },
  getSelectedRecords: jest.fn(() => SELECTED),
  refresh: jest.fn(),
  refreshParents: jest.fn(),
  showMessage: jest.fn(),
});

const messageBar: MessageBarHandle = { setMessage: jest.fn(), hide: jest.fn() };

/** The view of a dialog launched from `tab`, with the given launching-tab data. */
const viewLaunchedFrom = (tab: LaunchingTab): ViewProxy =>
  createViewProxy(makeFormHandle({ amount: 7 }).handle, undefined, {
    messageBar,
    controller: makeController(),
    viewController: makeViewController(),
    data: { activeTabId: "T-1", parentWindow: { windowId: "W-1" }, launchingTab: tab },
  });

type Handle = Record<string, unknown>;

describe("Classic launching tab (parentWindow.activeView, processOwnerView)", () => {
  it("reads the launching tab's context, selection and last selected record", () => {
    const launching = buildLaunchingView(makeLaunchingTab());

    expect(call(launching.getContextInfo)()).toEqual(CONTEXT);
    expect(call((launching.viewGrid as Handle).getSelectedRecords)()).toBe(SELECTED);
    expect(call((launching.viewGrid as Handle).getSelectedRecord)()).toEqual({ id: "R-1" });
    expect(launching.lastRecordSelected).toEqual({ id: "R-1" });
    expect(launching.name).toBe("Payment Plan");
  });

  it("reloads the tab from every Classic entry point, and the tabs above from parentView", () => {
    const tab = makeLaunchingTab();
    const launching = buildLaunchingView(tab);

    call(launching.refresh)();
    call((launching.viewGrid as Handle).refreshGrid)();
    call((launching.viewForm as Handle).refresh)();
    expect(tab.refresh).toHaveBeenCalledTimes(3);

    call((launching.parentView as Handle).refresh)();
    expect(tab.refreshParents).toHaveBeenCalledTimes(1);
    expect(call((launching.parentView as Handle).getContextInfo)()).toEqual(CONTEXT);
  });

  it("shows a message on the window through the tab's message bar", () => {
    const tab = makeLaunchingTab();
    const launching = buildLaunchingView(tab);

    call((launching.messageBar as Handle).setMessage)("success", undefined, "Payment created");

    expect(tab.showMessage).toHaveBeenCalledWith("success", null, "Payment created");
  });

  it("can be serialized: lastRecordSelected is not enumerable and parentView has no cycle", () => {
    const launching = buildLaunchingView(makeLaunchingTab());

    expect(() => JSON.stringify(launching)).not.toThrow();
    expect(Object.keys(launching)).not.toContain("lastRecordSelected");
  });

  it("backs parentWindow.view, parentWindow.activeView, processOwnerView and sourceView of the dialog's view", () => {
    const view = viewLaunchedFrom(makeLaunchingTab());
    const parentWindow = view.parentWindow as Handle;

    expect(parentWindow.view).toBe(parentWindow.activeView);
    expect(view.processOwnerView).toBe(parentWindow.view);
    expect(view.sourceView).toBe(parentWindow.view);
    expect(call((parentWindow.view as Handle).getContextInfo)()).toEqual(CONTEXT);
    // The parentWindow data (the tab) is kept.
    expect(parentWindow.windowId).toBe("W-1");
  });

  it("opens a nested process from parentWindow.view.standardWindow, as Classic", () => {
    const viewController = makeViewController();
    const view = createViewProxy(makeFormHandle().handle, undefined, {
      messageBar,
      viewController,
      data: { launchingTab: makeLaunchingTab() },
    });
    const parentView = (view.parentWindow as Handle).view as Handle;

    call((parentView.standardWindow as Handle).openProcess)({ processId: "P-9" });

    expect(viewController.openProcess).toHaveBeenCalledWith({ processId: "P-9" });
  });
});
