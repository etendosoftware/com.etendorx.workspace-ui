import type { EntityData } from "@workspaceui/api-client/src/api/types";
import { createOBShim } from "@/utils/ob/obShim";
import { isc } from "../dialogs";
import {
  buildLaunchingView,
  ROWS_TRANSFORM,
  createFormProxy,
  createGridProxy,
  createItemProxy,
  createViewProxy,
  gridScopeOf,
  type LaunchingTab,
  type MessageBarHandle,
  type ViewProxy,
} from "../scriptProxies";
import {
  call,
  makeController,
  makeFormHandle,
  makeGridController,
  makeViewController,
} from "../test-utils/scriptProxyFixtures";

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
    expect(launching.tabId).toBe("T-1");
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

  it("gives parentWindow.views[0].getParentRecord(): the record the process was opened from, when only one", () => {
    const tab = makeLaunchingTab();
    const views = (viewLaunchedFrom(tab).parentWindow as Handle).views as Handle[];

    expect(call(views[0].getParentRecord)()).toBeNull();
    (tab.getSelectedRecords as jest.Mock).mockReturnValue([{ id: "R-1", percentage: 20 }]);
    expect(call(views[0].getParentRecord)()).toEqual({ id: "R-1", percentage: 20 });
  });

  it("gives the root tab's record from parentWindow.views[0].getParentRecord() when the dialog knows it", () => {
    const invoice = { id: "INV-1", invoiceDate: "2026-11-30" };
    const tab = { ...makeLaunchingTab(), getRootRecord: jest.fn(() => invoice) };
    (tab.getSelectedRecords as jest.Mock).mockReturnValue([{ id: "SCHEDULE-1" }]);
    const views = (viewLaunchedFrom(tab).parentWindow as Handle).views as Handle[];

    expect(call(views[0].getParentRecord)()).toBe(invoice);
  });

  it("gives parentWindow the Classic windowId of the launching window", () => {
    const view = createViewProxy(makeFormHandle().handle, undefined, {
      messageBar,
      data: { windowId: "W-9", parentWindow: { name: "Tab" } },
    });

    expect((view.parentWindow as Handle).windowId).toBe("W-9");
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

describe("Classic item members", () => {
  const PARAMETERS = {
    docdate: { name: "Document Date", dBColumnName: "docdate" },
    org: { name: "Organization", dBColumnName: "ad_org_id" },
  } as never;

  const formWithDefaults = (values: Record<string, unknown>, defaults: Record<string, unknown>) => {
    const fixture = makeFormHandle(values);
    fixture.handle.getDefaultValue = (name) => defaults[name];
    return fixture;
  };

  it("shows and hides a field through item.visible, and reads its state", () => {
    const controller = makeController();
    const item = createItemProxy(makeFormHandle().handle, "Organization", {}, controller);

    item.visible = false;
    expect(controller.setDisplayed).toHaveBeenCalledWith("Organization", false);
    expect(item.visible).toBe(true);
  });

  it("resets a field to the value the dialog opened with", () => {
    const { handle, values } = formWithDefaults({ Organization: "O-2" }, { Organization: "O-1" });
    const item = createItemProxy(handle, "Organization", {}, makeController());

    call(item.resetValue)();

    expect(values.Organization).toBe("O-1");
  });

  it("writes a Date as the form keeps dates", () => {
    const { handle, values } = makeFormHandle();
    const item = createItemProxy(handle, "Document Date", {}, makeController());

    call(item.setDateParameterValue)(new Date(2026, 0, 5));

    expect(values["Document Date"]).toBe("2026-01-05");
  });

  it("keeps the text box style scripts append to, and redraws its value with refreshDisplayValue", () => {
    const item = createItemProxy(makeFormHandle().handle, "Organization", {}, makeController());

    item.textBoxStyle = `${item.textBoxStyle}Required`;

    expect(item.textBoxStyle).toBe("OBFormFieldInputRequired");
    expect(() => call(item.refreshDisplayValue)()).not.toThrow();
  });

  it("focuses a field given the item itself", () => {
    const controller = makeController();
    const form = createFormProxy(makeFormHandle().handle, PARAMETERS, controller);

    call(form.focusInItem)(form.getItem("docdate"));

    expect(controller.focusField).toHaveBeenCalledWith("Document Date");
  });
});

describe("Classic grid members", () => {
  const ROWS = [
    { id: "A", amount: 1 },
    { id: "B", amount: 2 },
  ] as EntityData[];

  const gridOver = (overrides = {}) => {
    const controller = makeGridController({
      getRows: jest.fn(() => ROWS),
      getSelectedRecords: jest.fn(() => [ROWS[1]]),
      getRecordIndex: jest.fn((record: EntityData) => ROWS.findIndex((row) => row.id === record.id)),
      getEditValues: jest.fn(() => ({ amount: 5 })),
      ...overrides,
    });
    return { controller, grid: createGridProxy({ rows: [], selectedRecords: [] }, controller) };
  };

  it("selects and deselects by record as well as by index", () => {
    const { controller, grid } = gridOver();

    call(grid.deselectRecord)(ROWS[1]);
    call(grid.selectRecord)(0);

    expect(controller.deselectRecord).toHaveBeenCalledWith(1);
    expect(controller.selectRecord).toHaveBeenCalledWith(0);
  });

  it("answers selectAllRecords and getSelection as Classic", () => {
    const { controller, grid } = gridOver();

    call(grid.selectAllRecords)();

    expect(controller.userSelectAllRecords).toHaveBeenCalled();
    expect(call(grid.getSelection)()).toEqual([ROWS[1]]);
  });

  it("gives the selected records with their edited values as pneSelectedRecords", () => {
    const { grid } = gridOver();

    expect(grid.pneSelectedRecords).toEqual([{ id: "B", amount: 5 }]);
  });

  it("finds a loaded record with the SmartClient find(property, value) and the native find", () => {
    const { grid } = gridOver();
    const localData = grid.data.localData as unknown as { find: (...args: unknown[]) => unknown };

    expect(localData.find("id", "B")).toEqual(ROWS[1]);
    expect(localData.find((row: EntityData) => row.id === "A")).toEqual(ROWS[0]);
    expect(Object.keys(grid.data.localData)).toEqual(["0", "1"]);
  });

  it("reaches the dialog's message bar through parentElement", () => {
    const { grid } = gridOver();
    grid.view = { messageBar };

    expect((grid.parentElement as Handle).messageBar).toBe(messageBar);
  });
});

describe("Classic dialog chrome", () => {
  it("closes the dialog from parentElement.parentElement.closeClick()", () => {
    const viewController = { ...makeViewController(), close: jest.fn() };
    const view = createViewProxy(makeFormHandle().handle, undefined, { messageBar, viewController });

    call((view.parentElement as Handle & { parentElement: Handle }).parentElement.closeClick)();

    expect(viewController.close).toHaveBeenCalled();
  });

  it("lists the footer buttons also as popupButtons.members[0].members", () => {
    const buttons = [{ _buttonValue: "OK" }, { _buttonValue: "CANCEL" }] as never[];
    const view = createViewProxy(makeFormHandle().handle, undefined, {
      messageBar,
      viewController: makeViewController(buttons),
    });
    const members = (view.popupButtons as { members: Handle[] }).members;

    expect(members[0].members).toBe(members);
    expect(Object.keys(members[0])).not.toContain("members");
  });
});

describe("Classic isc and OB stubs", () => {
  it("builds the dummy criterion and a text item descriptor", () => {
    const dummy = isc.OBRestDataSource.getDummyCriterion();

    expect(dummy.fieldName).toBe(isc.OBRestDataSource.DUMMY_CRITERION_NAME);
    expect(isc.OBTextItem.create({ name: "bankStatementLineId", value: "L-1" })).toEqual({
      name: "bankStatementLineId",
      value: "L-1",
    });
  });

  it("keeps OB.TestRegistry.registry empty, so test-only shortcuts never apply", () => {
    expect(createOBShim().TestRegistry.registry).toEqual({});
  });
});

describe("Classic value map write followed by setValue", () => {
  it("shows the label the script gave the value", () => {
    const { handle, values } = makeFormHandle();
    const controller = makeController({ Currency: [{ id: "102", value: "102", label: "EUR" }] });
    const item = createItemProxy(handle, "Currency", {}, controller);

    call(item.setValue)("102");

    expect(values["Currency$_identifier"]).toBe("EUR");
  });
});

describe("Classic section items (form.getItem('<fieldGroupId>'))", () => {
  const PARAMETERS = {
    bp: { name: "Business Partner", dBColumnName: "BusinessPartner", fieldGroup: "800000" },
  } as never;

  const sectionController = () => ({
    ...makeController(),
    setSectionDisplayed: jest.fn(),
    setSectionExpanded: jest.fn(),
    isSectionDisplayed: jest.fn(() => false),
  });

  it("shows, hides, expands and collapses the section of a field group", () => {
    const controller = sectionController();
    const section = createFormProxy(makeFormHandle().handle, PARAMETERS, controller).getItem("800000");

    call(section.hide)();
    call(section.show)();
    call(section.expandSection)();
    call(section.collapseSection)();

    expect(controller.setSectionDisplayed.mock.calls).toEqual([
      ["800000", false],
      ["800000", true],
    ]);
    expect(controller.setSectionExpanded.mock.calls).toEqual([
      ["800000", true],
      ["800000", false],
    ]);
    expect(call(section.isVisible)()).toBe(false);
  });

  it("still resolves a parameter by name before a field group", () => {
    const section = createFormProxy(makeFormHandle().handle, PARAMETERS, sectionController()).getItem(
      "BusinessPartner"
    );

    expect(section.name).toBe("BusinessPartner");
    expect(section.expandSection).toBeUndefined();
  });
});

describe("Classic grid filter editor and transformData", () => {
  it("reads, sets and applies the filter editor through the controller", () => {
    const controller = makeGridController({
      getFilterEditorValues: jest.fn(() => ({ documentNo: "100" })),
      setFilterEditorValues: jest.fn(),
      filterByEditor: jest.fn(),
    });
    const grid = createGridProxy({ rows: [], selectedRecords: [] }, controller);
    const editForm = call((grid.filterEditor as Handle).getEditForm)() as Handle;

    expect(call(editForm.getValues)()).toEqual({ documentNo: "100" });
    call(grid.setFilterEditorCriteria)({ paymentMethodName: "Transfer" });
    call(grid.filterByEditor)();

    expect(controller.setFilterEditorValues).toHaveBeenCalledWith({ paymentMethodName: "Transfer" });
    expect(controller.filterByEditor).toHaveBeenCalled();
  });

  it("tells whether a row has rejected cells and reads an edited record by index or by record", () => {
    const rowHasErrors = jest.fn((record: EntityData) => record.id === "2");
    const getEditedRecord = jest.fn((index: number) => ({ id: String(index) }) as EntityData);
    const getRecordIndex = jest.fn(() => 4);
    const grid = createGridProxy(
      { rows: [], selectedRecords: [] },
      makeGridController({ rowHasErrors, getEditedRecord, getRecordIndex })
    );

    expect(call(grid.rowHasErrors)({ id: "2" })).toBe(true);
    expect(call(grid.rowHasErrors)({ id: "3" })).toBe(false);
    expect(call(grid.getEditedRecord)(1)).toEqual({ id: "1" });
    expect(call(grid.getEditedRecord)({ id: "X" })).toEqual({ id: "4" });
  });

  it("runs a transformData function as Classic: on the ResultSet, with Super returning nothing", () => {
    const setTransformData = jest.fn();
    const grid = createGridProxy({ rows: [], selectedRecords: [] }, makeGridController({ setTransformData }));
    grid.parameterName = "order_invoice";
    const seen: unknown[] = [];

    (grid.dataProperties as Handle).transformData = function (
      this: { dataSource: { view: { parameterName: string } }; Super: (...args: unknown[]) => unknown },
      newData: EntityData[]
    ) {
      seen.push(this.dataSource.view.parameterName);
      const data = (this.Super("transformData", arguments) as EntityData[] | undefined) || newData;
      return data.map((row) => ({ ...row, sorted: true }));
    };
    const transform = setTransformData.mock.calls[0][0] as (rows: EntityData[]) => EntityData[];

    expect(transform([{ id: "1" } as EntityData])).toEqual([{ id: "1", sorted: true }]);
    expect(seen).toEqual(["order_invoice"]);
  });

  it("reads in transformData the properties a script set on another handle of the same grid", () => {
    const setTransformData = jest.fn();
    const scope = {};
    const controller = makeGridController({ setTransformData });
    const grid = createGridProxy({ rows: [], selectedRecords: [] }, controller, undefined, gridScopeOf(scope, "grid"));
    const seen: unknown[] = [];
    (grid.dataProperties as Handle).transformData = function (
      this: { dataSource: { view: { viewGrid: Handle } } },
      newData: EntityData[]
    ) {
      seen.push(this.dataSource.view.viewGrid.changedTrxType);
      this.dataSource.view.viewGrid.changedTrxType = false;
      return newData;
    };
    const other = createGridProxy({ rows: [], selectedRecords: [] }, controller, undefined, gridScopeOf(scope, "grid"));
    other.changedTrxType = true;

    const transform = setTransformData.mock.calls[0][0] as (rows: EntityData[]) => EntityData[];
    transform([]);

    expect(seen).toEqual([true]);
    expect(other.changedTrxType).toBe(false);
  });
});

describe("Classic grid.dataSource hold (Match Statement)", () => {
  it("holds the grid's requests when a script nulls dataSource, and releases them when it restores it", () => {
    let held = false;
    const setFetchHeld = jest.fn((value: boolean) => {
      held = value;
    });
    const grid = createGridProxy(
      { rows: [], selectedRecords: [] },
      makeGridController({ setFetchHeld, isFetchHeld: () => held })
    );

    grid.dataSourceOrig = grid.dataSource;
    grid.dataSource = null;
    expect(grid.dataSource).toBeNull();

    grid.dataSource = grid.dataSourceOrig;
    expect(setFetchHeld.mock.calls).toEqual([[true], [false]]);
    expect(grid.dataSource).toBeTruthy();
  });
});

describe("Classic item.fetchData on a selector", () => {
  it("asks the selector for its options again and calls back as Classic", async () => {
    const options = [{ id: "PRD", _identifier: "Process Made Payment(s)" }];
    const controller = { ...makeController(), fetchOptions: jest.fn(async () => options) };
    const item = createItemProxy(makeFormHandle().handle, "document_action", {}, controller);
    const callback = jest.fn();

    call(item.fetchData)(callback);
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.fetchOptions).toHaveBeenCalledWith("document_action");
    expect(callback).toHaveBeenCalledWith(item, { status: 0, totalRows: 1 }, options, {});
  });

  it("calls back with the current options of a field whose options no selector requests", () => {
    const controller = makeController({ document_action: [{ id: "A", value: "PRD", label: "Process" }] });
    const item = createItemProxy(makeFormHandle().handle, "document_action", {}, controller);
    const callback = jest.fn();

    call(item.fetchData)(callback);

    expect(callback).toHaveBeenCalledWith(
      item,
      { status: 0, totalRows: 1 },
      [{ id: "PRD", _identifier: "Process" }],
      {}
    );
  });
});

describe("Classic grid Super", () => {
  it("runs the grid's own behavior with the arguments spread or as the caller's arguments object", () => {
    const callDefault = jest.fn();
    const grid = createGridProxy({ rows: [], selectedRecords: [] }, makeGridController({ callDefault }));

    call(grid.Super)("removeRecordClick", 2, { id: "R" });
    (function (this: unknown, ..._args: unknown[]) {
      // biome-ignore lint/style/noArguments: Classic overrides pass their own arguments object
      call(grid.Super)("removeRecordClick", arguments);
    })(3, { id: "S" });

    expect(callDefault.mock.calls).toEqual([
      ["removeRecordClick", [2, { id: "R" }]],
      ["removeRecordClick", [3, { id: "S" }]],
    ]);
  });
});

describe("Classic multi selector value", () => {
  const MULTI = { name: "Document Type", dBColumnName: "document_type", reference: "87E6CFF8F71548AFA33F181C317970B5" };

  it("reads the selected ids as an array, as OBMultiSelectorItem.getValue()", () => {
    const { handle } = makeFormHandle({ "Document Type": "361, 304" });
    const item = createItemProxy(handle, "Document Type", {}, makeController(), undefined, MULTI as never);

    expect(item.getValue()).toEqual(["361", "304"]);
  });

  it("reads an empty selection as an empty array", () => {
    const { handle } = makeFormHandle({ "Document Type": "" });
    const item = createItemProxy(handle, "Document Type", {}, makeController(), undefined, MULTI as never);

    expect(item.getValue()).toEqual([]);
  });
});

describe("Classic transformData set before the grid exists", () => {
  it("keeps the transform in the grid's script scope, so the grid applies it from its first delivery", () => {
    const scope: Record<string, unknown> = {};
    const grid = createGridProxy({ rows: [], selectedRecords: [] }, undefined, undefined, scope);

    (grid.dataProperties as Handle).transformData = (rows: EntityData[]) => rows.map((row) => ({ ...row, seen: true }));
    const transform = (scope as Record<symbol, unknown>)[ROWS_TRANSFORM] as (rows: EntityData[]) => EntityData[];

    expect(transform([{ id: "1" } as EntityData])).toEqual([{ id: "1", seen: true }]);
  });
});

describe("Script properties shared through the modal scope", () => {
  it("deletes a property a script assigned, as on a Classic object", () => {
    const scope: Record<string, unknown> = {};
    const grid = createGridProxy({ rows: [], selectedRecords: [] }, undefined, undefined, scope);
    const sameGrid = createGridProxy({ rows: [], selectedRecords: [] }, undefined, undefined, scope);

    grid.preventDistributingOnSelectionChanged = true;
    expect(sameGrid.preventDistributingOnSelectionChanged).toBe(true);

    delete grid.preventDistributingOnSelectionChanged;
    expect(sameGrid.preventDistributingOnSelectionChanged).toBeUndefined();
  });
});
