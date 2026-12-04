import type { ProcessDefinition, ProcessParameter } from "@workspaceui/api-client/src/api/types";
import {
  bindsClassicName,
  buildDelegatingBody,
  CLASSIC_HOOK_RUNNER,
  createClassicHookRunner,
  HOOK_FAILED_MESSAGE,
  HOOK_UNAVAILABLE_MESSAGE,
  namedHookScope,
  resolveClassicFunction,
  resolveProcessHookBodies,
  selectHookBody,
  selectParameterHookBody,
} from "@/utils/processes/definition/classicFunctionNames";
import { compileStringFunction } from "@/utils/functions";
import * as hookConventions from "@/utils/processes/definition/hookConventions";
import { HOOK_CONVENTION } from "@/utils/processes/definition/hookConventions";
import { DIRECT_EXECUTE_BODY } from "@/utils/processes/definition/manualHandler";
import { logger } from "@/utils/logger";
import { clearUiExtensionFailures, recordUiExtensionFailure } from "@/utils/processes/definition/uiExtensionFailures";

jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));

const CLASSIC_NAME = "OB.ETRVS.OnChange.organizationOnChange";
const PROCESS_ID = "71E00A0E964E43AE81C5AFBCDCA5F87C";
const PARAMETER_ID = "4EDC18E376BB4EEB937AE1F1EF4EB8B1";
const FIELD_BODY = "(item) => 'field'";
const FAILED_FILE = { javaPackage: "com.acme", path: "main.js", stage: "syntax" as const, message: "Unexpected token" };

/** An OB object where `fn` is registered under the Classic name. */
const obWith = (fn: unknown) => ({ ETRVS: { OnChange: { organizationOnChange: fn } } });

/** An OB object where `fn` is registered by identifier. */
const obWithRegistry = (registry: string, id: string, hook: string, fn: unknown) => ({
  NewUI: { [registry]: { [id]: { [hook]: fn } } },
});

/** A label source that formats the key with its parameters, to assert which message was used. */
const labelledOb = (extra: Record<string, unknown> = {}) => ({
  ...extra,
  I18N: { getLabel: (key: string, params: string[] = []) => `${key}|${params.join("|")}` },
});

beforeEach(() => {
  jest.clearAllMocks();
  clearUiExtensionFailures();
});

describe("resolveClassicFunction", () => {
  it("returns the function registered under the Classic name", () => {
    const fn = jest.fn();
    expect(resolveClassicFunction(CLASSIC_NAME, obWith(fn))).toBe(fn);
    expect(resolveClassicFunction(` ${CLASSIC_NAME} `, obWith(fn))).toBe(fn);
  });

  it("returns undefined when the path is missing, not a function or not under OB", () => {
    expect(resolveClassicFunction(CLASSIC_NAME, {})).toBeUndefined();
    expect(resolveClassicFunction("OB.ETRVS", { ETRVS: { x: 1 } })).toBeUndefined();
    expect(resolveClassicFunction("window.alert", { alert: jest.fn() })).toBeUndefined();
    expect(resolveClassicFunction(null, {})).toBeUndefined();
  });
});

describe("selectHookBody", () => {
  const fn = jest.fn();

  it("keeps the EM_ETMETA_* body first", () => {
    expect(selectHookBody({ kind: "onLoad", body: FIELD_BODY, classicName: CLASSIC_NAME }, obWith(fn))).toBe(
      FIELD_BODY
    );
  });

  it("does not bind module scripts without an OB scope", () => {
    expect(selectHookBody({ kind: "onLoad", classicName: CLASSIC_NAME }, undefined)).toBeUndefined();
  });

  it("delegates to the function registered under the Classic name", () => {
    expect(selectHookBody({ kind: "onLoad", body: "  ", classicName: ` ${CLASSIC_NAME} ` }, obWith(fn))).toBe(
      buildDelegatingBody("onLoad", CLASSIC_NAME, HOOK_CONVENTION.CLASSIC)
    );
  });

  it("delegates a missing name when a module script failed, so the failure is reported", () => {
    recordUiExtensionFailure(FAILED_FILE);
    expect(selectHookBody({ kind: "onProcess", classicName: CLASSIC_NAME }, {})).toBe(
      buildDelegatingBody("onProcess", CLASSIC_NAME, HOOK_CONVENTION.CLASSIC)
    );
  });

  it("leaves a missing name unbound and warns once when every script loaded", () => {
    expect(selectHookBody({ kind: "onProcess", classicName: CLASSIC_NAME }, {})).toBeUndefined();
    selectHookBody({ kind: "onProcess", classicName: CLASSIC_NAME }, {});
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("never turns an invalid name into code, nor falls back to the registry", () => {
    const registered = obWithRegistry("processes", PROCESS_ID, "onLoad", fn);
    const source = {
      kind: "onLoad" as const,
      classicName: "alert('x')",
      registry: { name: "processes" as const, id: PROCESS_ID },
    };
    expect(selectHookBody(source, registered)).toBeUndefined();
  });

  it("uses the identifier registration only when the field and the Classic name are empty", () => {
    const registered = obWithRegistry("processes", PROCESS_ID, "onLoad", fn);
    const source = { kind: "onLoad" as const, registry: { name: "processes" as const, id: PROCESS_ID } };
    expect(selectHookBody(source, registered)).toBe(
      buildDelegatingBody("onLoad", `OB.NewUI.processes.${PROCESS_ID}.onLoad`)
    );
  });

  it("ignores an identifier registration that does not exist or has an invalid id", () => {
    recordUiExtensionFailure(FAILED_FILE);
    const registered = obWithRegistry("processes", PROCESS_ID, "onLoad", fn);
    expect(
      selectHookBody({ kind: "onLoad", registry: { name: "processes", id: "bad-id" } }, registered)
    ).toBeUndefined();
    expect(
      selectHookBody({ kind: "onProcess", registry: { name: "processes", id: PROCESS_ID } }, registered)
    ).toBeUndefined();
  });
});

describe("selectParameterHookBody", () => {
  const parameter = {
    id: PARAMETER_ID,
    onChangeFunction: CLASSIC_NAME,
    etmetaOnGridLoad: FIELD_BODY,
  } as unknown as ProcessParameter;

  it("selects the change hook from the Classic name and the grid hook from its field", () => {
    const ob = obWith(jest.fn());
    expect(selectParameterHookBody(parameter, "onParameterChange", ob)).toBe(
      buildDelegatingBody("onParameterChange", CLASSIC_NAME, HOOK_CONVENTION.CLASSIC)
    );
    expect(selectParameterHookBody(parameter, "onGridLoad", ob)).toBe(FIELD_BODY);
  });

  it("selects a grid hook registered by parameter identifier", () => {
    const ob = obWithRegistry("parameters", PARAMETER_ID, "onGridLoad", jest.fn());
    const unnamed = { id: PARAMETER_ID } as unknown as ProcessParameter;
    expect(selectParameterHookBody(unnamed, "onGridLoad", ob)).toBe(
      buildDelegatingBody("onGridLoad", `OB.NewUI.parameters.${PARAMETER_ID}.onGridLoad`)
    );
  });
});

describe("resolveProcessHookBodies", () => {
  it("resolves every process hook with the field taking precedence", () => {
    const ob = { APRM: { onLoad: jest.fn(), onProcess: jest.fn() } };
    const definition = {
      id: PROCESS_ID,
      etmetaOnload: null,
      etmetaOnprocess: FIELD_BODY,
      etmetaOnRefresh: null,
      loadFunction: "OB.APRM.onLoad",
      clientSideValidation: "OB.APRM.onProcess",
      refreshFunction: null,
    } as unknown as ProcessDefinition;

    expect(resolveProcessHookBodies(definition, ob)).toEqual({
      etmetaOnload: buildDelegatingBody("onLoad", "OB.APRM.onLoad", HOOK_CONVENTION.CLASSIC),
      etmetaOnprocess: FIELD_BODY,
      etmetaOnRefresh: null,
    });
  });

  describe("manual process handler", () => {
    const MANUAL = {
      id: PROCESS_ID,
      uIPattern: "M",
      javaClassName: "OB.AEATSII.send",
      etmetaOnload: null,
      etmetaOnprocess: null,
    } as unknown as ProcessDefinition;

    it("executes directly and calls the handler bound by its Classic name with the manual convention", () => {
      expect(resolveProcessHookBodies(MANUAL, { AEATSII: { send: jest.fn() } })).toEqual({
        etmetaOnload: DIRECT_EXECUTE_BODY,
        etmetaOnprocess: buildDelegatingBody("onProcess", "OB.AEATSII.send", HOOK_CONVENTION.MANUAL),
        etmetaOnRefresh: null,
      });
    });

    it("keeps the process without hooks, not even its other Classic names, when no module defines the handler", () => {
      const withLoadName = { ...MANUAL, loadFunction: "OB.AEATSII.onLoad" } as ProcessDefinition;
      expect(resolveProcessHookBodies(withLoadName, { AEATSII: { onLoad: jest.fn() } })).toEqual({
        etmetaOnload: null,
        etmetaOnprocess: null,
        etmetaOnRefresh: null,
      });
    });

    it("keeps the field code of a manual process that has it", () => {
      const withCode = { ...MANUAL, etmetaOnprocess: FIELD_BODY } as ProcessDefinition;
      expect(resolveProcessHookBodies(withCode, { AEATSII: { send: jest.fn() } }).etmetaOnprocess).toBe(FIELD_BODY);
    });
  });
});

describe("namedHookScope", () => {
  it("binds only the contexts that carry the runner", () => {
    const OB = {};
    expect(namedHookScope({ OB, [CLASSIC_HOOK_RUNNER]: jest.fn() })).toBe(OB);
    expect(namedHookScope({ OB })).toBeUndefined();
  });
});

describe("bindsClassicName", () => {
  it("binds a name a module function implements", () => {
    expect(bindsClassicName(CLASSIC_NAME, obWith(jest.fn()))).toBe(true);
  });

  it("binds a missing name while a module file failed, so the runner can say which", () => {
    recordUiExtensionFailure(FAILED_FILE);
    expect(bindsClassicName(CLASSIC_NAME, {})).toBe(true);
  });

  it("leaves a missing name unbound and says so once in the console", () => {
    expect(bindsClassicName("OB.Unique.unbound", {})).toBe(false);
    expect(bindsClassicName("OB.Unique.unbound", {})).toBe(false);
    expect(
      (logger.warn as jest.Mock).mock.calls.filter(([text]) => String(text).includes("OB.Unique.unbound"))
    ).toHaveLength(1);
  });
});

describe("createClassicHookRunner", () => {
  const messageBar = { setMessage: jest.fn() };

  it("calls the function with the hook arguments and returns its result", () => {
    const fn = jest.fn(() => "done");
    const run = createClassicHookRunner({ ob: obWith(fn), messageBar });
    expect(run("onParameterChange", CLASSIC_NAME, ["item", "view"])).toBe("done");
    expect(fn).toHaveBeenCalledWith("item", "view");
  });

  it("runs through a delegating body compiled like any hook", async () => {
    const fn = jest.fn(async (process: unknown) => ({ process }));
    const runner = createClassicHookRunner({ ob: obWith(fn), messageBar });
    const hook = compileStringFunction(buildDelegatingBody("onLoad", CLASSIC_NAME), { [CLASSIC_HOOK_RUNNER]: runner });
    await expect(hook("process", "view")).resolves.toEqual({ process: "process" });
  });

  it("passes the convention of the binding from the delegating body to the runner", () => {
    const runner = jest.fn();
    const body = buildDelegatingBody("onLoad", CLASSIC_NAME, HOOK_CONVENTION.CLASSIC);
    compileStringFunction(body, { [CLASSIC_HOOK_RUNNER]: runner })("process", "view");
    expect(runner).toHaveBeenCalledWith("onLoad", CLASSIC_NAME, ["process", "view"], HOOK_CONVENTION.CLASSIC);
  });

  it("calls the function through the invoker of the hook kind and convention", () => {
    const fn = jest.fn();
    const invoke = jest.fn(() => "invoked");
    const invokerFor = jest.spyOn(hookConventions, "invokerFor").mockReturnValue(invoke);
    const run = createClassicHookRunner({ ob: obWith(fn), messageBar });
    expect(run("onLoad", CLASSIC_NAME, ["process", "view"], HOOK_CONVENTION.CLASSIC)).toBe("invoked");
    expect(invokerFor).toHaveBeenCalledWith("onLoad", HOOK_CONVENTION.CLASSIC, fn);
    expect(invoke).toHaveBeenCalledWith(fn, ["process", "view"], obWith(fn));
    invokerFor.mockRestore();
  });

  it("uses the New UI convention when the body names none", () => {
    const invokerFor = jest.spyOn(hookConventions, "invokerFor");
    createClassicHookRunner({ ob: obWith(jest.fn()), messageBar })("onLoad", CLASSIC_NAME, []);
    expect(invokerFor).toHaveBeenCalledWith("onLoad", HOOK_CONVENTION.NEW_UI, expect.any(Function));
    invokerFor.mockRestore();
  });

  it("shows a thrown error in the message bar and throws it again", () => {
    const error = new Error("boom");
    const run = createClassicHookRunner({
      ob: labelledOb(
        obWith(() => {
          throw error;
        })
      ),
      messageBar,
    });
    expect(() => run("onLoad", CLASSIC_NAME, [])).toThrow(error);
    expect(messageBar.setMessage).toHaveBeenCalledWith("error", null, `${HOOK_FAILED_MESSAGE}|${CLASSIC_NAME}|boom`);
  });

  it("shows a rejected promise in the message bar and rejects again", async () => {
    const run = createClassicHookRunner({ ob: labelledOb(obWith(() => Promise.reject("nope"))), messageBar });
    await expect(run("onGridLoad", CLASSIC_NAME, [])).rejects.toBe("nope");
    expect(messageBar.setMessage).toHaveBeenCalledWith("error", null, `${HOOK_FAILED_MESSAGE}|${CLASSIC_NAME}|nope`);
  });

  it("names the failing module file when the function is missing", () => {
    recordUiExtensionFailure(FAILED_FILE);
    const run = createClassicHookRunner({ ob: labelledOb(), messageBar });
    expect(() => run("onLoad", CLASSIC_NAME, [])).toThrow(HOOK_UNAVAILABLE_MESSAGE);
    expect(messageBar.setMessage).toHaveBeenCalledWith(
      "error",
      null,
      expect.stringContaining("com.acme/main.js (syntax: Unexpected token)")
    );
  });

  it("leaves onProcess errors to its caller, which already shows them", () => {
    const run = createClassicHookRunner({
      ob: obWith(() => {
        throw new Error("boom");
      }),
      messageBar,
    });
    expect(() => run("onProcess", CLASSIC_NAME, [])).toThrow("boom");
    expect(messageBar.setMessage).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });

  it("formats the text without a catalog", () => {
    const run = createClassicHookRunner({ ob: {} });
    expect(() => run("onLoad", CLASSIC_NAME, [])).toThrow(`${HOOK_UNAVAILABLE_MESSAGE}: ${CLASSIC_NAME}`);
  });
});
