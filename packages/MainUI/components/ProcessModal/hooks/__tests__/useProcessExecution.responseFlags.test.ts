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

import "../testUtils/useProcessExecution.mocks";
import { renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { REPORT_EXECUTION_TIMEOUT_MS, useProcessExecution } from "../useProcessExecution";
import { makeParams } from "../testUtils/makeProcessExecutionParams";
import { currencyMessage, RECORD_A } from "@/utils/testUtils/serverMessages";

const mockOpenRecordLink = jest.fn();
jest.mock("@/hooks/navigation/useOpenRecordLink", () => ({ useOpenRecordLink: () => mockOpenRecordLink }));

const mockFetchJson = (data: unknown) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: jest.fn().mockResolvedValue(data),
  }) as jest.Mock;
};

const SUCCESS_RESPONSE = {
  responseActions: [{ showMsgInProcessView: { msgType: "success", msgText: "Done" } }],
};

/**
 * Mocks two sequential fetch calls:
 *   1st — process execution returning the given responseActions
 *   2nd — tab metadata fetch used by handleNavigateToTab
 * Returns the mock router so tests can assert on `replace`.
 */
const mockDirectTabNavigation = (responseActions: unknown[]) => {
  const mockRouter = { replace: jest.fn() };
  let callCount = 0;
  global.fetch = jest.fn().mockImplementation(() => {
    callCount++;
    return Promise.resolve({
      ok: true,
      json: jest.fn().mockResolvedValue(callCount === 1 ? { responseActions } : { window: "WIN-X" }),
    });
  }) as jest.Mock;
  return mockRouter;
};

const runProcess = async (params: Parameters<typeof makeParams>[0]) => {
  const { result } = renderHook(() => useProcessExecution(makeParams(params)));
  await result.current.executeJavaProcess({});
  return result;
};

const runDirectTabProcess = async (responseActions: unknown[]) => {
  const mockRouter = mockDirectTabNavigation(responseActions);
  const { result } = renderHook(() => useProcessExecution(makeParams({ router: mockRouter })));
  await result.current.executeJavaProcess({});
  return mockRouter;
};

describe("useProcessExecution — executeJavaProcess response flags", () => {
  it.each([
    ["refreshParent is absent", { retryExecution: true }],
    ["refreshParent=true", { retryExecution: true, refreshParent: true }],
    ["refreshParent=false", { retryExecution: true, refreshParent: false }],
    ["the flag is nested under response.data", { response: { data: { retryExecution: true } } }],
  ])("keeps the dialog open with its grids as they are on a retry (%s), as Classic", async (_case, response) => {
    mockFetchJson(response);
    const setGridRefreshKey = jest.fn();
    const setResult = jest.fn();

    await runProcess({ setGridRefreshKey, setResult });

    // The selection the user made survives: only a refreshGridParameter action reloads a grid of the dialog.
    expect(setGridRefreshKey).not.toHaveBeenCalled();
    expect(setResult).toHaveBeenCalledWith(expect.objectContaining({ keepOpen: true }));
  });

  it("does not set keepOpen=true when retryExecution is absent from the response", async () => {
    mockFetchJson(SUCCESS_RESPONSE);
    const setResult = jest.fn();

    await runProcess({ setResult });

    const keepOpenCall = setResult.mock.calls.find(
      ([arg]) => arg && typeof arg === "object" && "keepOpen" in arg && arg.keepOpen === true
    );
    expect(keepOpenCall).toBeUndefined();
  });

  it("keeps the dialog open with the success message when retryExecution=true, as Classic", async () => {
    mockFetchJson({ retryExecution: true, refreshParent: true, ...SUCCESS_RESPONSE });
    const setResult = jest.fn();
    const onClose = jest.fn();

    (toast.success as jest.Mock).mockClear();

    await runProcess({ setResult, onClose });

    expect(setResult).toHaveBeenCalledWith(expect.objectContaining({ success: true, keepOpen: true }));
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  describe("success toast (Classic shows a message only when the handler returns one)", () => {
    beforeEach(() => {
      (toast.success as jest.Mock).mockClear();
    });

    it("closes without a toast when the response carries no message", async () => {
      mockFetchJson({ refreshParent: true });
      const onClose = jest.fn();

      await runProcess({ onClose });

      expect(toast.success).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });

    it("closes with the toast when the response carries a message", async () => {
      mockFetchJson(SUCCESS_RESPONSE);
      const onClose = jest.fn();

      await runProcess({ onClose });

      expect(toast.success).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });
  });

  /** Builds a scriptContext whose OB shim exposes a spyable executeJSON. */
  const makeScriptContextWithExecuteJSON = (executeJSON: jest.Mock) => ({
    OB: { Utilities: { Action: { executeJSON } } },
  });

  it("dispatches the server responseActions registry-first via OB.Utilities.Action.executeJSON", async () => {
    const responseActions = [
      { refreshGridParameter: { gridName: "Accounts" } },
      { refreshGrid: {} },
      { showVATGrid: {} },
      { updateVATTotal: { amount: "0.00" } },
      { showMsgInProcessView: { msgText: "done" } },
    ];
    mockFetchJson({ retryExecution: true, responseActions });
    const executeJSON = jest.fn();

    const { result } = renderHook(() =>
      useProcessExecution(makeParams({ scriptContext: makeScriptContextWithExecuteJSON(executeJSON) }))
    );
    await result.current.executeJavaProcess({});

    // Custom (showVATGrid/updateVATTotal) + built-in refreshes dispatched; the
    // message key is skipped (handled by the success flow → no double effect).
    expect(executeJSON).toHaveBeenCalledTimes(1);
    expect(executeJSON).toHaveBeenCalledWith(
      [
        { refreshGridParameter: { gridName: "Accounts" } },
        { refreshGrid: {} },
        { showVATGrid: {} },
        { updateVATTotal: { amount: "0.00" } },
      ],
      null,
      undefined,
      expect.any(Object)
    );
  });

  it("does not call executeJSON when the response has no dispatchable actions", async () => {
    mockFetchJson({ retryExecution: true });
    const executeJSON = jest.fn();

    const { result } = renderHook(() =>
      useProcessExecution(makeParams({ scriptContext: makeScriptContextWithExecuteJSON(executeJSON) }))
    );
    await result.current.executeJavaProcess({});

    expect(executeJSON).not.toHaveBeenCalled();
  });
});

describe("grid refresh actions on a retry", () => {
  it("leaves the grid refreshes to the response actions instead of remounting the dialog grids", async () => {
    const responseActions = [{ refreshGrid: {} }, { refreshGridParameter: { gridName: "payment_pick" } }];
    mockFetchJson({ retryExecution: true, refreshParent: false, responseActions });
    const executeJSON = jest.fn();
    const setGridRefreshKey = jest.fn();
    const setResult = jest.fn();

    const { result } = renderHook(() =>
      useProcessExecution(
        makeParams({
          setGridRefreshKey,
          setResult,
          scriptContext: { OB: { Utilities: { Action: { executeJSON } } } },
        })
      )
    );
    await result.current.executeJavaProcess({});

    // refreshGrid reloads the launching tab and refreshGridParameter the named grid, as Classic runs them.
    expect(executeJSON).toHaveBeenCalledWith(responseActions, null, undefined, expect.any(Object));
    expect(setGridRefreshKey).not.toHaveBeenCalled();
    expect(setResult).toHaveBeenCalledWith(expect.objectContaining({ keepOpen: true }));
  });
});

describe("openDirectTab auto-navigation", () => {
  it("navigates automatically when openDirectTab accompanies a success message", async () => {
    const mockRouter = await runDirectTabProcess([
      { showMsgInProcessView: { msgType: "success", msgText: "Done" } },
      { openDirectTab: { tabId: "TAB-X", recordId: "REC-Y" } },
    ]);
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringContaining("window"));
  });

  it("navigates automatically when only openDirectTab is in responseActions (no message)", async () => {
    const mockRouter = await runDirectTabProcess([{ openDirectTab: { tabId: "TAB-Z", recordId: "REC-Z" } }]);
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringContaining("window"));
  });

  it.each([
    ["with a message", [{ showMsgInProcessView: { msgType: "success", msgText: "Done" } }]],
    ["alone", []],
  ])("opens the grid with the filter of the action or a new record, %s", async (_case, messages) => {
    mockOpenRecordLink.mockClear();
    const criteria = JSON.stringify({ fieldName: "documentNo", operator: "iEquals", value: "1" });

    const mockRouter = await runDirectTabProcess([...messages, { openDirectTab: { tabId: "TAB-F", criteria } }]);
    await runDirectTabProcess([...messages, { openDirectTab: { tabId: "TAB-N", command: "NEW" } }]);

    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockOpenRecordLink.mock.calls).toEqual([
      [{ tabId: "TAB-F", recordId: undefined, opensNewRecord: false, criteria }],
      [{ tabId: "TAB-N", recordId: undefined, opensNewRecord: true, criteria: undefined }],
    ]);
  });

  it("navigates to grid mode (no recordId) when openDirectTab has no recordId", async () => {
    const mockRouter = await runDirectTabProcess([
      { showMsgInProcessView: { msgType: "success", msgText: "Done" } },
      { openDirectTab: { tabId: "TAB-G" } },
    ]);
    expect(mockRouter.replace).toHaveBeenCalledWith(expect.stringContaining("window"));
  });
});

describe("message for the window that openDirectTab opens", () => {
  const openTab = { openDirectTab: { tabId: "TAB-X", recordId: "REC-Y" } };
  const viewMessage = { showMsgInView: { msgType: "success", msgText: "Order in temporal status" } };

  const shownMessages = () =>
    (toast.success as jest.Mock).mock.calls.map(([content, options]) => {
      const element = options?.description ?? content;
      return element.props.message;
    });

  beforeEach(() => (toast.success as jest.Mock).mockClear());

  it("is shown after the result of the process", async () => {
    await runDirectTabProcess([
      { showMsgInProcessView: { msgType: "success", msgText: "Order created" } },
      openTab,
      viewMessage,
    ]);
    expect(shownMessages()).toEqual(["Order created", "Order in temporal status"]);
  });

  it("is shown once when it is the only message", async () => {
    await runDirectTabProcess([openTab, viewMessage]);
    expect(shownMessages()).toEqual(["Order in temporal status"]);
  });
});

describe("links inside the text of the message", () => {
  it.each(["success", "warning"] as const)("wait for the click in a %s toast that stays open", async (msgType) => {
    (toast[msgType] as jest.Mock).mockClear();
    const msgText = currencyMessage(RECORD_A, "A");

    const mockRouter = await runDirectTabProcess([{ showMsgInProcessView: { msgType, msgText } }]);

    expect(mockRouter.replace).not.toHaveBeenCalled();
    const [, options] = (toast[msgType] as jest.Mock).mock.calls[0];
    expect(options.description.props.message).toBe(msgText);
    expect(options.duration).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("multi-record invocation", () => {
  const TWO_RECORDS = [{ id: "REC-1" }, { id: "REC-2" }];
  const COMBINED_TEXT = "PROCESS EXECUTED: 1 registers successfully processed and 1 registers failed.";

  /** The combined answer of a `com.smf.jobs` multi-record handler, typed by `msgType`. */
  const combinedResponse = (msgType: string) => ({
    responseActions: [{ showMsgInProcessView: { msgType, msgTitle: msgType, msgText: COMBINED_TEXT } }],
  });

  /** Runs the direct Java execution for `records` and returns the hook params spies. */
  const runDirectExecution = async (
    records: Array<{ id: string }>,
    { isMultiRecord = true, response = SUCCESS_RESPONSE as unknown } = {}
  ) => {
    mockFetchJson(response);
    (toast.success as jest.Mock).mockClear();
    (toast.warning as jest.Mock).mockClear();
    const spies = { onClose: jest.fn(), onSuccess: jest.fn(), setResult: jest.fn() };
    // The hook does not await its transition; keep it to wait for the response handling.
    let transition: Promise<void> = Promise.resolve();
    const { result } = renderHook(() =>
      useProcessExecution(
        makeParams({
          ...spies,
          javaClassName: "com.example.MyProcess",
          button: { processDefinition: { id: "PDef-001", parameters: {}, isMultiRecord } },
          selectedRecords: records,
          getRecordIds: jest.fn(() => records.map((r) => r.id)),
          startTransition: (fn: () => Promise<void>) => {
            transition = fn();
          },
        })
      )
    );
    await result.current.handleDirectJavaProcessExecute();
    await transition;
    return spies;
  };

  const sentRecordIds = () => JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body).recordIds;

  it("sends a single request with every selected record id when isMultiRecord=true", async () => {
    await runDirectExecution(TWO_RECORDS);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(sentRecordIds()).toEqual(["REC-1", "REC-2"]);
  });

  it("sends a single request when isMultiRecord=false even with multiple records", async () => {
    await runDirectExecution(TWO_RECORDS, { isMultiRecord: false });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("sends only the selected record id when one record is selected", async () => {
    await runDirectExecution([{ id: "REC-1" }]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(sentRecordIds()).toEqual(["REC-1"]);
  });

  it("shows a combined partial failure once, as a warning, and refreshes once", async () => {
    const { onClose, onSuccess } = await runDirectExecution(TWO_RECORDS, { response: combinedResponse("warning") });
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect((toast.warning as jest.Mock).mock.calls[0][1].description.props.message).toBe(COMBINED_TEXT);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows a combined success once", async () => {
    const { onSuccess } = await runDirectExecution(TWO_RECORDS, { response: combinedResponse("success") });
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.warning).not.toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("keeps a combined error in the modal without a success toast", async () => {
    const { onClose, setResult } = await runDirectExecution(TWO_RECORDS, { response: combinedResponse("error") });
    expect(setResult).toHaveBeenLastCalledWith(expect.objectContaining({ messageType: "error", error: COMBINED_TEXT }));
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("OBUIAPP_Report execution", () => {
  const REPORT_ID = "68A8BDCCDCC54B4E8D2D780334B6FF1D";
  const DOWNLOAD_ACTION = {
    OBUIAPP_downloadReport: {
      processParameters: { reportId: REPORT_ID },
      tmpfileName: "tmp.pdf",
      fileName: "Aging.pdf",
    },
  };
  /** Classic `BaseReportActionHandler` answer: retry + success message + file action. */
  const REPORT_RESPONSE = {
    retryExecution: true,
    responseActions: [{ showMsgInProcessView: { msgType: "success", msgText: "Report generated" } }, DOWNLOAD_ACTION],
  };

  const requestedUrl = (): string => (global.fetch as jest.Mock).mock.calls[0][0];

  it("sends the report id as the reportId request parameter", async () => {
    mockFetchJson(REPORT_RESPONSE);
    await runProcess({ reportId: REPORT_ID });
    expect(new URL(requestedUrl(), "https://host").searchParams.get("reportId")).toBe(REPORT_ID);
  });

  it("does not send reportId for a non-report process", async () => {
    mockFetchJson(SUCCESS_RESPONSE);
    await runProcess({});
    expect(requestedUrl()).not.toContain("reportId");
  });

  it("keeps the modal open with the success banner after the report is generated", async () => {
    mockFetchJson(REPORT_RESPONSE);
    const setResult = jest.fn();
    const onClose = jest.fn();

    await runProcess({ reportId: REPORT_ID, setResult, onClose });

    expect(setResult).toHaveBeenCalledWith(
      expect.objectContaining({ keepOpen: true, success: true, data: "Report generated" })
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("dispatches the report file action through executeJSON", async () => {
    mockFetchJson(REPORT_RESPONSE);
    const executeJSON = jest.fn();

    await runProcess({ reportId: REPORT_ID, scriptContext: { OB: { Utilities: { Action: { executeJSON } } } } });

    expect(executeJSON).toHaveBeenCalledWith([DOWNLOAD_ACTION], null, undefined, expect.any(Object));
  });

  describe("execution deadline", () => {
    /** A fetch that never answers and rejects like the browser once its signal is aborted. */
    const mockHangingFetch = () => {
      global.fetch = jest.fn().mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
          })
      ) as jest.Mock;
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("aborts a report that exceeds the deadline and shows the timeout message", async () => {
      mockHangingFetch();
      const setResult = jest.fn();
      const { result } = renderHook(() => useProcessExecution(makeParams({ reportId: REPORT_ID, setResult })));

      const execution = result.current.executeJavaProcess({});
      await jest.advanceTimersByTimeAsync(REPORT_EXECUTION_TIMEOUT_MS);
      await execution;

      expect(setResult).toHaveBeenCalledWith({ success: false, error: "process.reportTimeout" });
    });

    it("keeps waiting until the deadline is reached", async () => {
      mockHangingFetch();
      const setResult = jest.fn();
      const { result } = renderHook(() => useProcessExecution(makeParams({ reportId: REPORT_ID, setResult })));

      result.current.executeJavaProcess({});
      await jest.advanceTimersByTimeAsync(REPORT_EXECUTION_TIMEOUT_MS - 1);

      expect(setResult).not.toHaveBeenCalled();
    });

    it("does not apply a deadline to a non-report process", async () => {
      mockHangingFetch();
      const { result } = renderHook(() => useProcessExecution(makeParams({})));

      result.current.executeJavaProcess({});
      await jest.advanceTimersByTimeAsync(REPORT_EXECUTION_TIMEOUT_MS * 2);

      expect((global.fetch as jest.Mock).mock.calls[0][1].signal).toBeUndefined();
    });

    it("delivers a report that finishes before the deadline", async () => {
      mockFetchJson(REPORT_RESPONSE);
      const setResult = jest.fn();

      await runProcess({ reportId: REPORT_ID, setResult });

      expect(setResult).toHaveBeenCalledWith(expect.objectContaining({ keepOpen: true, success: true }));
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
