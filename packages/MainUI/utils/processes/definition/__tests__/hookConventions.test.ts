import { callWithNewUiArguments, HOOK_CONVENTION, invokerFor } from "@/utils/processes/definition/hookConventions";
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

  it("calls a marked function with the New UI arguments whatever the convention", () => {
    const fn = markNewUiSignature(jest.fn());
    for (const convention of Object.values(HOOK_CONVENTION)) {
      expect(invokerFor("onProcess", convention, fn)).toBe(callWithNewUiArguments);
    }
  });
});
