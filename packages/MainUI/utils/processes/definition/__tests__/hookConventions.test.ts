import {
  CLASSIC_VALIDATION_FAILED,
  callClassicOnProcess,
  callWithNewUiArguments,
  HOOK_CONVENTION,
  invokerFor,
} from "@/utils/processes/definition/hookConventions";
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

describe("Classic calls of the functions bound by their Classic name", () => {
  /** A function that records its `this` and arguments. */
  const recorder = () => {
    const calls: Array<{ self: unknown; args: unknown[] }> = [];
    const fn = function (this: unknown, ...args: unknown[]) {
      calls.push({ self: this, args });
      return "result";
    };
    return { fn, calls };
  };

  it.each([
    ["onLoad", [PROCESS, VIEW], VIEW, [VIEW]],
    ["onRefresh", [VIEW], VIEW, [VIEW]],
    ["onGridLoad", ["grid", VIEW, {}], "grid", ["grid"]],
    ["onParameterChange", ["item", VIEW, "form", null], undefined, ["item", VIEW, "form", null]],
  ] as const)("calls %s with the Classic this and arguments", (kind, newUiArgs, self, classicArgs) => {
    const { fn, calls } = recorder();
    const result = invokerFor(kind, HOOK_CONVENTION.CLASSIC, fn)(fn, [...newUiArgs]);
    expect(result).toBe("result");
    expect(calls[0].args).toEqual(classicArgs);
    if (self !== undefined) {
      expect(calls[0].self).toBe(self);
    }
  });

  it("passes the grid dictionary functions their Classic arguments as they come", () => {
    const fn = jest.fn();
    invokerFor("onGridSelection", HOOK_CONVENTION.CLASSIC, fn)(fn, ["grid", "record", true]);
    expect(fn).toHaveBeenCalledWith("grid", "record", true);
  });
});

describe("callClassicOnProcess", () => {
  const view = (response: unknown = { message: { severity: "success" } }) => ({
    buttonValue: "CO",
    executeProcess: jest.fn(async () => response),
  });

  it("runs the process when the script calls actionHandlerCall, with this = view", async () => {
    const current = view();
    let self: unknown;
    const fn = function (
      this: unknown,
      received: unknown,
      actionHandlerCall: () => void,
      _fail: unknown,
      info: unknown
    ) {
      self = this;
      expect(received).toBe(current);
      expect(info).toEqual({ buttonValue: "CO" });
      actionHandlerCall();
    };

    await expect(callClassicOnProcess(fn, current)).resolves.toEqual({ message: { severity: "success" } });
    expect(self).toBe(current);
    expect(current.executeProcess).toHaveBeenCalledWith("CO");
  });

  it("waits for a decision taken later, after a confirmation", async () => {
    const current = view();
    let decide: () => void = () => undefined;
    const fn = (_view: unknown, actionHandlerCall: () => void) => {
      decide = actionHandlerCall;
    };

    const pending = callClassicOnProcess(fn, current);
    expect(current.executeProcess).not.toHaveBeenCalled();
    decide();
    await expect(pending).resolves.toEqual({ message: { severity: "success" } });
  });

  it("resolves the validation failure without running the process", async () => {
    const current = view();
    const fn = (_view: unknown, _call: unknown, clientSideValidationFail: () => void) => clientSideValidationFail();

    await expect(callClassicOnProcess(fn, current)).resolves.toBe(CLASSIC_VALIDATION_FAILED);
    expect(current.executeProcess).not.toHaveBeenCalled();
  });

  it("keeps only the first decision", async () => {
    const current = view();
    const fn = (_view: unknown, actionHandlerCall: () => void, clientSideValidationFail: () => void) => {
      clientSideValidationFail();
      actionHandlerCall();
    };

    await expect(callClassicOnProcess(fn, current)).resolves.toBe(CLASSIC_VALIDATION_FAILED);
    expect(current.executeProcess).not.toHaveBeenCalled();
  });

  it("rejects when the script throws", async () => {
    const fn = () => {
      throw new Error("boom");
    };
    await expect(callClassicOnProcess(fn, view())).rejects.toThrow("boom");
  });

  it("is the invoker of a Classic onProcess", async () => {
    const current = view();
    const fn = (_view: unknown, actionHandlerCall: () => void) => actionHandlerCall();
    await invokerFor("onProcess", HOOK_CONVENTION.CLASSIC, fn)(fn, [PROCESS, current]);
    expect(current.executeProcess).toHaveBeenCalled();
  });
});
