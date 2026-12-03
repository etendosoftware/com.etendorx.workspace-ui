import { callWithNewUiArguments, HOOK_CONVENTION, invokerFor } from "@/utils/processes/definition/hookConventions";
import { MANUAL_HANDLER_DONE } from "@/utils/processes/definition/manualHandler";
import { hasNewUiSignature, markNewUiSignature, NEW_UI_SIGNATURE } from "@/utils/processes/definition/registryNames";

const PROCESS = { id: "process" };
const VIEW = { theForm: {} };

describe("markNewUiSignature", () => {
  it("returns the same function, marked", () => {
    const fn = () => "done";
    expect(markNewUiSignature(fn)).toBe(fn);
    expect(hasNewUiSignature(fn)).toBe(true);
  });

  it("keeps the flag out of the enumerable properties", () => {
    const fn = markNewUiSignature(() => undefined);
    expect(Object.keys(fn)).toEqual([]);
    expect(Object.getOwnPropertyDescriptor(fn, NEW_UI_SIGNATURE)?.enumerable).toBe(false);
  });

  it("can mark the same function twice", () => {
    const fn = markNewUiSignature(() => undefined);
    expect(() => markNewUiSignature(fn)).not.toThrow();
  });

  it("returns a value that is not a function unchanged", () => {
    const value = { a: 1 };
    expect(markNewUiSignature(value)).toBe(value);
    expect(hasNewUiSignature(value)).toBe(false);
  });

  it("does not report an unmarked function", () => {
    expect(hasNewUiSignature(() => undefined)).toBe(false);
  });
});

describe("invokerFor", () => {
  it("calls with the New UI arguments for the New UI convention", () => {
    const fn = jest.fn(() => "result");
    const invoke = invokerFor("onLoad", HOOK_CONVENTION.NEW_UI, fn);
    expect(invoke).toBe(callWithNewUiArguments);
    expect(invoke(fn, [PROCESS, VIEW])).toBe("result");
    expect(fn).toHaveBeenCalledWith(PROCESS, VIEW);
  });

  it("calls a manual handler the Classic way for the manual convention", () => {
    const handler = jest.fn();
    const result = invokerFor("onProcess", HOOK_CONVENTION.MANUAL, handler)(handler, [PROCESS, VIEW]);
    expect(handler.mock.calls[0][0]).toMatchObject({ uiPattern: "M", actionHandler: handler });
    expect(result).toBe(MANUAL_HANDLER_DONE);
  });

  it("passes the dialog's OB to the manual handler's window messages", () => {
    const executeJSON = jest.fn();
    const handler = jest.fn((params: { button: { contextView: { messageBar: { setMessage: Function } } } }) =>
      params.button.contextView.messageBar.setMessage("info", null, "done")
    );
    invokerFor("onProcess", HOOK_CONVENTION.MANUAL, handler)(handler, [PROCESS, VIEW], {
      Utilities: { Action: { executeJSON } },
    });
    expect(executeJSON).toHaveBeenCalled();
  });

  it("calls a marked function with the New UI arguments whatever the convention", () => {
    const fn = markNewUiSignature(jest.fn());
    for (const convention of Object.values(HOOK_CONVENTION)) {
      expect(invokerFor("onProcess", convention, fn)).toBe(callWithNewUiArguments);
    }
  });
});
