import type { ProcessDefinition } from "@workspaceui/api-client/src/api/types";
import { compileStringFunction } from "@/utils/functions";
import { isCloseModalResult, isDirectExecuteResult } from "@/utils/processes/definition/directExecute";
import {
  bindsManualHandler,
  buildManualHandlerCall,
  callManualHandler,
  DIRECT_EXECUTE_BODY,
  MANUAL_HANDLER_DONE,
} from "@/utils/processes/definition/manualHandler";

const HANDLER = "OB.AEATSII.send";
const PROCESS = {
  id: "2ECF46DAAEEB486EAF79D3594D50DE5F",
  name: "Send to SII",
  uIPattern: "M",
  javaClassName: HANDLER,
} as unknown as ProcessDefinition;
const SELECTED = [{ id: "INV-1" }];
const sourceView = { tabId: "263", getContextInfo: () => ({ inpTabId: "263" }) };

const view = () => ({
  processDefinition: PROCESS,
  windowId: "167",
  sourceView,
  hookData: { selectedRecords: SELECTED },
  openProcess: jest.fn(),
});

describe("bindsManualHandler", () => {
  it("binds a manual process with a Classic handler name and no New UI field code", () => {
    expect(bindsManualHandler(PROCESS)).toBe(true);
  });

  it("does not bind a manual process that has New UI field code", () => {
    expect(bindsManualHandler({ ...PROCESS, etmetaOnprocess: "async () => {}" })).toBe(false);
    expect(bindsManualHandler({ ...PROCESS, etmetaOnload: "() => ({ type: 'directExecute' })" })).toBe(false);
  });

  it("does not bind a non-manual process nor a handler that is not an OB name", () => {
    expect(bindsManualHandler({ ...PROCESS, uIPattern: "A" })).toBe(false);
    expect(bindsManualHandler({ ...PROCESS, javaClassName: "com.acme.Handler" })).toBe(false);
  });
});

describe("DIRECT_EXECUTE_BODY", () => {
  it("compiles to an onLoad that asks for direct execution", () => {
    expect(isDirectExecuteResult(compileStringFunction(DIRECT_EXECUTE_BODY, {})())).toBe(true);
  });
});

describe("buildManualHandlerCall", () => {
  it("builds the Classic params and standard window from the onProcess view", () => {
    const handler = jest.fn();
    const current = view();
    const { params, standardWindow } = buildManualHandlerCall(current, handler, undefined);

    expect(params).toMatchObject({
      paramWindow: true,
      processId: PROCESS.id,
      windowId: "167",
      windowTitle: "Send to SII",
      uiPattern: "M",
      actionHandler: handler,
    });
    const contextView = (params.button as { contextView: Record<string, unknown> }).contextView;
    expect(params.processOwnerView).toBe(contextView);
    expect(contextView.tabId).toBe("263");
    expect((contextView.viewGrid as { getSelectedRecords: () => unknown }).getSelectedRecords()).toBe(SELECTED);
    expect(standardWindow).toMatchObject({ openProcess: current.openProcess, view: contextView });
  });

  it("gives the window the Classic owner view and a grid refresh", () => {
    const executeJSON = jest.fn();
    const { params, standardWindow } = buildManualHandlerCall(view(), jest.fn(), {
      Utilities: { Action: { executeJSON } },
    });
    const contextView = (params.button as { contextView: { viewGrid: { refreshGrid: Function } } }).contextView;

    expect((standardWindow.getProcessOwnerView as Function)(PROCESS.id)).toBe(contextView);
    contextView.viewGrid.refreshGrid();
    expect(executeJSON).toHaveBeenCalledWith([{ refreshGrid: {} }]);
  });

  it("gives the window Classic getView(tabId), refresh() and the launching tabId", () => {
    const executeJSON = jest.fn();
    const { standardWindow } = buildManualHandlerCall(view(), jest.fn(), { Utilities: { Action: { executeJSON } } });
    const tabView = (standardWindow.getView as (tabId: string) => Record<string, unknown>)("263");

    expect(tabView).toBe(standardWindow.view);
    expect((standardWindow.activeView as Record<string, unknown>).tabId).toBe("263");
    (tabView.refresh as () => void)();
    (standardWindow.refresh as () => void)();
    expect(executeJSON).toHaveBeenCalledTimes(2);
    expect(executeJSON).toHaveBeenCalledWith([{ refreshGrid: {} }]);
  });

  it("reloads through the launching tab's own refresh when it has one", () => {
    const executeJSON = jest.fn();
    const tabRefresh = jest.fn();
    const { params, standardWindow } = buildManualHandlerCall(
      { ...view(), sourceView: { ...sourceView, refresh: tabRefresh } },
      jest.fn(),
      { Utilities: { Action: { executeJSON } } }
    );
    const contextView = (params.button as { contextView: Record<string, unknown> }).contextView;

    (contextView.refresh as () => void)();
    (contextView.viewGrid as { refreshGrid: () => void }).refreshGrid();
    (standardWindow.refresh as () => void)();
    (params.button as { closeProcessPopup: () => void }).closeProcessPopup();

    expect(tabRefresh).toHaveBeenCalledTimes(4);
    expect(executeJSON).not.toHaveBeenCalled();
  });

  it("shows the handler's window messages as a window notification", () => {
    const executeJSON = jest.fn();
    const { params } = buildManualHandlerCall(view(), jest.fn(), { Utilities: { Action: { executeJSON } } });
    const contextView = (params.button as { contextView: { messageBar: { setMessage: Function } } }).contextView;

    contextView.messageBar.setMessage("success", "Sent", "2 invoices sent");

    expect(executeJSON).toHaveBeenCalledWith([
      { showMsgInView: { msgType: "success", msgTitle: "Sent", msgText: "2 invoices sent" } },
    ]);
  });
});

describe("callManualHandler", () => {
  it("calls the handler with this = params and closes the dialog", () => {
    let receiver: unknown;
    const handler = jest.fn(function (this: unknown) {
      receiver = this;
    });

    const result = callManualHandler(handler, [PROCESS, view()], undefined);

    const [params, standardWindow] = handler.mock.calls[0] as unknown[];
    expect(receiver).toBe(params);
    expect(standardWindow).toHaveProperty("view");
    expect(isCloseModalResult(result)).toBe(true);
  });

  it("waits for an asynchronous handler before closing", async () => {
    let finished = false;
    const handler = async () => {
      await Promise.resolve();
      finished = true;
    };

    await expect(callManualHandler(handler, [PROCESS, view()], undefined)).resolves.toBe(MANUAL_HANDLER_DONE);
    expect(finished).toBe(true);
  });

  it("lets a handler error reach the dialog", () => {
    const handler = () => {
      throw new Error("no connection");
    };
    expect(() => callManualHandler(handler, [PROCESS, view()], undefined)).toThrow("no connection");
  });
});
