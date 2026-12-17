import { fetchUiExtensions } from "@workspaceui/api-client/src/api/uiExtensions";
import { renderHook, waitFor } from "@testing-library/react";
import {
  MODULE_STYLE_ATTRIBUTE,
  applyUiExtensionStyles,
  applyUiExtensions,
  loadUiExtensions,
  useUiExtensions,
} from "@/utils/processes/definition/uiExtensions";
import { resetSessionState } from "@/utils/session/resetSessionState";
import { logger } from "@/utils/logger";
import { getUiExtensionFailures } from "@/utils/processes/definition/uiExtensionFailures";

jest.mock("@workspaceui/api-client/src/api/uiExtensions", () => ({ fetchUiExtensions: jest.fn() }));
jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));

const mockedFetch = fetchUiExtensions as jest.MockedFunction<typeof fetchUiExtensions>;

const moduleWith = (javaPackage: string, code: string, apiVersion = 1) => ({
  javaPackage,
  version: "1.0.0",
  apiVersion,
  files: [{ path: "main.js", code }],
});

describe("applyUiExtensions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSessionState();
  });

  it("runs the files in order with the context in scope, registering on OB", () => {
    const OB: Record<string, unknown> = {};
    applyUiExtensions(
      [
        moduleWith("a.base", "OB.A = { value: () => base };"),
        moduleWith("b.ext", "const prev = OB.A.value; OB.A.value = () => prev() + 1;"),
      ],
      { OB, base: 41 }
    );
    expect((OB.A as { value: () => number }).value()).toBe(42);
  });

  it("records a file that throws while registering, and keeps running the others", () => {
    const OB: Record<string, unknown> = {};
    applyUiExtensions([moduleWith("broken", "throw new Error('boom');"), moduleWith("ok", "OB.ok = true;")], {
      OB,
    });
    expect(OB.ok).toBe(true);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(getUiExtensionFailures()).toEqual([
      expect.objectContaining({ javaPackage: "broken", path: "main.js", stage: "run", message: "boom" }),
    ]);
  });
});

describe("loadUiExtensions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSessionState();
  });

  it("fetches once per session and skips modules written for a newer API", async () => {
    mockedFetch.mockResolvedValue([moduleWith("ok", ""), moduleWith("newer", "", 99)]);

    const first = await loadUiExtensions();
    const second = await loadUiExtensions();

    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(first.map((m) => m.javaPackage)).toEqual(["ok"]);
    expect(second).toBe(first);

    resetSessionState();
    await loadUiExtensions();
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("returns no modules and retries later when the request fails", async () => {
    mockedFetch.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([moduleWith("ok", "")]);

    expect(await loadUiExtensions()).toEqual([]);
    expect((await loadUiExtensions()).map((m) => m.javaPackage)).toEqual(["ok"]);
  });

  it("leaves out a file with a syntax error, records it and keeps the valid ones", async () => {
    mockedFetch.mockResolvedValue([
      {
        ...moduleWith("broken", 'console.log("test);'),
        files: [
          { path: "bad.js", code: 'console.log("test);' },
          { path: "good.js", code: "OB.good = true;" },
        ],
      },
    ]);

    const loaded = await loadUiExtensions();

    expect(loaded[0].files.map((f) => f.path)).toEqual(["good.js"]);
    expect(getUiExtensionFailures()).toEqual([
      expect.objectContaining({ javaPackage: "broken", path: "bad.js", stage: "syntax" }),
    ]);

    resetSessionState();
    expect(getUiExtensionFailures()).toEqual([]);
  });
});

describe("module style sheets", () => {
  const moduleStyles = (javaPackage: string, css: string) => ({
    ...moduleWith(javaPackage, ""),
    styles: [{ path: "main.css", code: css }],
  });
  const injected = () => [...document.head.querySelectorAll(`style[${MODULE_STYLE_ATTRIBUTE}]`)];

  beforeEach(() => {
    jest.clearAllMocks();
    resetSessionState();
  });

  it("adds the declared style sheets once the modules load, one <style> per sheet", async () => {
    mockedFetch.mockResolvedValue([moduleStyles("com.acme", ".acme { color: red; }"), moduleWith("plain", "")]);

    await loadUiExtensions();

    expect(injected()).toHaveLength(1);
    expect(injected()[0].getAttribute(MODULE_STYLE_ATTRIBUTE)).toBe("newui/com.acme/main.css");
    expect(injected()[0].textContent).toBe(".acme { color: red; }");
  });

  it("replaces a sheet already present instead of adding it twice", () => {
    applyUiExtensionStyles([moduleStyles("com.acme", ".a {}")]);
    applyUiExtensionStyles([moduleStyles("com.acme", ".b {}")]);

    expect(injected()).toHaveLength(1);
    expect(injected()[0].textContent).toBe(".b {}");
  });

  it("removes the sheets when the session ends", () => {
    applyUiExtensionStyles([moduleStyles("com.acme", ".a {}")]);

    resetSessionState();

    expect(injected()).toHaveLength(0);
  });
});

describe("useUiExtensions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSessionState();
  });

  it("is ready with the modules once the shared request settles", async () => {
    mockedFetch.mockResolvedValue([moduleWith("ok", "")]);

    const { result } = renderHook(() => useUiExtensions(true));

    expect(result.current.ready).toBe(false);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.modules.map((m) => m.javaPackage)).toEqual(["ok"]);
  });

  it("is ready with no modules when the request fails, so a dialog never waits forever", async () => {
    mockedFetch.mockRejectedValue(new Error("offline"));

    const { result } = renderHook(() => useUiExtensions(true));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.modules).toEqual([]);
  });

  it("is never ready, and does not request, while disabled", async () => {
    const { result, rerender } = renderHook(({ enabled }) => useUiExtensions(enabled), {
      initialProps: { enabled: false },
    });
    expect(result.current.ready).toBe(false);
    expect(mockedFetch).not.toHaveBeenCalled();

    mockedFetch.mockResolvedValue([]);
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.ready).toBe(true));
    rerender({ enabled: false });
    expect(result.current.ready).toBe(false);
  });
});
