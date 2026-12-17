import { act, renderHook } from "@testing-library/react";
import { useForm } from "react-hook-form";
import type { ProcessParameter } from "@workspaceui/api-client/src/api/types";
import { compileStringFunction } from "@/utils/functions";
import { logger } from "@/utils/logger";
import type {
  FieldController,
  FooterButtonHandle,
  GridController,
  GridResolver,
  ViewController,
} from "@/utils/processes/definition/scriptProxies";
import { useParameterChangeHooks } from "../useParameterChangeHooks";
import { createOBShim } from "@/utils/ob/obShim";
import { CLASSIC_HOOK_RUNNER, createClassicHookRunner } from "@/utils/processes/definition/classicFunctionNames";

jest.mock("@/utils/logger", () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

const messageBar = { setMessage: jest.fn(), hide: jest.fn() };

/** Code of the change functions of the current test, by parameter name. */
const changeBodies = new Map<string, string>();

/** The Classic name of a parameter's change function, whose code `withChangeFunctions` registers. */
const changeFunctionOf = (name: string, body: string | null): string | null => {
  if (!body) return null;
  changeBodies.set(name, body);
  return `OB.TEST.${name}`;
};

const param = (name: string, body: string | null): ProcessParameter =>
  ({ name, onChangeFunction: changeFunctionOf(name, body) }) as unknown as ProcessParameter;

/** The script context of a dialog whose module script registered the functions of the test's parameters. */
const withChangeFunctions = (context: Record<string, unknown>): Record<string, unknown> => {
  if (changeBodies.size === 0) return context;
  const functions = [...changeBodies].map(([name, body]) => [name, compileStringFunction(body, context)]);
  const OB = Object.assign((context.OB as object | undefined) ?? {}, { TEST: Object.fromEntries(functions) });
  return { ...context, OB, [CLASSIC_HOOK_RUNNER]: createClassicHookRunner({ ob: OB, messageBar }) };
};

/** FieldController of jest spies for asserting form-item API delegation. */
const makeController = (): FieldController => ({
  setRequired: jest.fn(),
  setDisabled: jest.fn(),
  setDisplayed: jest.fn(),
  setValueMap: jest.fn(),
  getValueMap: jest.fn(() => []),
  addField: jest.fn(),
  removeField: jest.fn(),
  focusField: jest.fn(),
});

/** ViewController of jest spies, with a configurable footer-button list. */
const makeViewController = (footerButtons: FooterButtonHandle[] = []): ViewController => ({
  refresh: jest.fn(),
  fireOnPause: jest.fn(),
  handleReadOnlyLogic: jest.fn(),
  handleButtonsStatus: jest.fn(),
  getSelection: jest.fn(() => []),
  selectAllRecords: jest.fn(),
  getFooterButtons: jest.fn(() => footerButtons),
  setCancelHidden: jest.fn(),
  setCloseHidden: jest.fn(),
});

/**
 * Mounts a real react-hook-form instance plus the hook under test, sharing the
 * same `form` reference. Returns helpers to drive value changes.
 */
function setup(
  parameters: Record<string, ProcessParameter>,
  context: Record<string, unknown>,
  fieldController?: FieldController,
  viewController?: ViewController,
  gridResolver?: GridResolver,
  enabled = true
) {
  const scriptContext = withChangeFunctions(context);
  const formHook = renderHook(() => useForm({ defaultValues: { p1: "", p2: "" } }));
  const form = formHook.result.current;
  const watchSpy = jest.spyOn(form, "watch");
  const hookRender = renderHook(
    ({ enabled: en }) =>
      useParameterChangeHooks({
        form,
        parameters,
        context: scriptContext,
        messageBar,
        fieldController,
        viewController,
        gridResolver,
        enabled: en,
      }),
    { initialProps: { enabled } }
  );
  const change = (name: string, value: unknown) => act(() => form.setValue(name, value, { shouldDirty: true }));
  const flush = () => act(() => jest.advanceTimersByTime(300));
  const setEnabled = (en: boolean) => hookRender.rerender({ enabled: en });
  return { form, hookRender, change, flush, setEnabled, watchSpy };
}

describe("useParameterChangeHooks", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    changeBodies.clear();
    messageBar.setMessage.mockClear();
    (logger.error as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("fires the compiled hook with the new value when the parameter changes", () => {
    const onChange = jest.fn();
    const { change, flush } = setup({ p1: param("p1", "(item) => onChange(item.getValue())") }, { onChange });

    change("p1", "hello");
    flush();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("hello");
  });

  it("does not fire when the parameter carries no hook body", () => {
    const onChange = jest.fn();
    const { change, flush } = setup({ p1: param("p1", null) }, { onChange });

    change("p1", "hello");
    flush();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not fire when the value did not actually change", () => {
    const onChange = jest.fn();
    const { change, flush } = setup({ p1: param("p1", "(item) => onChange(item.getValue())") }, { onChange });

    change("p1", ""); // same as the default value
    flush();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not re-fire when the hook sets its own parameter value (re-entrancy guard)", () => {
    const onChange = jest.fn();
    const { change, flush } = setup(
      { p1: param("p1", "(item) => { onChange(); item.setValue('echo'); }") },
      { onChange }
    );

    change("p1", "trigger");
    flush();
    flush(); // a recursive schedule would surface on a second drain

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("fires the function a module script registered under the Classic onChangeFunction name", () => {
    const organizationOnChange = jest.fn();
    const OB = { ETRVS: { organizationOnChange } };
    const named = { name: "p1", onChangeFunction: "OB.ETRVS.organizationOnChange" } as unknown as ProcessParameter;
    const { change, flush } = setup(
      { p1: named },
      { OB, [CLASSIC_HOOK_RUNNER]: createClassicHookRunner({ ob: OB, messageBar }) }
    );

    change("p1", "org");
    flush();

    expect(organizationOnChange).toHaveBeenCalledTimes(1);
  });

  it("does not bind Classic names when the context carries no runner", () => {
    const organizationOnChange = jest.fn();
    const named = { name: "p1", onChangeFunction: "OB.ETRVS.organizationOnChange" } as unknown as ProcessParameter;
    const { change, flush } = setup({ p1: named }, { OB: { ETRVS: { organizationOnChange } } });

    change("p1", "org");
    flush();

    expect(organizationOnChange).not.toHaveBeenCalled();
  });

  it("delegates an item mutation to the field controller", () => {
    const fieldController = makeController();
    const { change, flush } = setup({ p1: param("p1", "(item) => item.setRequired(false)") }, {}, fieldController);

    change("p1", "x");
    flush();

    expect(fieldController.setRequired).toHaveBeenCalledWith("p1", false);
  });

  it("delegates a form.hideItem call to the field controller", () => {
    const fieldController = makeController();
    const { change, flush } = setup(
      { p1: param("p1", "(item, view, form) => form.hideItem('p2')"), p2: param("p2", null) },
      {},
      fieldController
    );

    change("p1", "x");
    flush();

    expect(fieldController.setDisplayed).toHaveBeenCalledWith("p2", false);
  });

  it("degrades gracefully when no controller is wired (deferred method throws, swallowed)", () => {
    const { change, flush } = setup({ p1: param("p1", "(item) => item.setRequired(false)") }, {});

    change("p1", "x");
    expect(() => flush()).not.toThrow();
    expect(logger.error).toHaveBeenCalled();
  });

  it("stops firing after unmount", () => {
    const onChange = jest.fn();
    const { hookRender, change, flush } = setup(
      { p1: param("p1", "(item) => onChange(item.getValue())") },
      { onChange }
    );

    hookRender.unmount();
    change("p1", "late");
    flush();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("reaches the viewController from a hook calling view.refresh / view.popupButtons", () => {
    const doneButton: FooterButtonHandle = {
      _buttonValue: "DONE",
      title: "Done",
      hide: jest.fn(),
      show: jest.fn(),
      setDisabled: jest.fn(),
    };
    const viewController = makeViewController([doneButton]);
    const body = `(item, view) => {
      view.refresh();
      view.popupButtons.members.find((b) => b._buttonValue === 'DONE').hide();
    }`;
    const { change, flush } = setup({ p1: param("p1", body) }, {}, undefined, viewController);

    change("p1", "go");
    flush();

    expect(viewController.refresh).toHaveBeenCalled();
    expect(doneButton.hide).toHaveBeenCalled();
  });

  it("does not fire while disabled (initial seeding), absorbing the change into the baseline", () => {
    const onChange = jest.fn();
    const { change, flush } = setup(
      { p1: param("p1", "(item) => onChange(item.getValue())") },
      { onChange },
      undefined,
      undefined,
      undefined,
      false // seeding: not yet in steady state
    );

    change("p1", "seeded");
    flush();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("fires on a user change after enabling, and not for the already-seeded value", () => {
    const onChange = jest.fn();
    const { change, flush, setEnabled } = setup(
      { p1: param("p1", "(item) => onChange(item.getValue())") },
      { onChange },
      undefined,
      undefined,
      undefined,
      false
    );

    // Seeding phase: value applied while disabled -> absorbed, no fire.
    change("p1", "seeded");
    flush();
    expect(onChange).not.toHaveBeenCalled();

    // Steady state reached.
    setEnabled(true);

    // Re-applying the same seeded value is a no-op (baseline already holds it).
    change("p1", "seeded");
    flush();
    expect(onChange).not.toHaveBeenCalled();

    // A genuine user change now fires.
    change("p1", "typed");
    flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("typed");
  });

  it("does not re-subscribe form.watch when the enabled flag toggles", () => {
    const onChange = jest.fn();
    const { setEnabled, watchSpy } = setup(
      { p1: param("p1", "(item) => onChange(item.getValue())") },
      { onChange },
      undefined,
      undefined,
      undefined,
      false
    );

    const callsAfterMount = watchSpy.mock.calls.length;
    setEnabled(true);
    setEnabled(false);

    expect(watchSpy.mock.calls.length).toBe(callsAfterMount);
  });

  it("reaches a registered grid via view.theForm.getItem(...).canvas.viewGrid", () => {
    const selected = [{ id: "r1" }];
    const gridController = {
      getSelectedRecords: jest.fn(() => selected),
      selectRecord: jest.fn(),
      deselectRecord: jest.fn(),
      selectSingleRecord: jest.fn(),
      deselectAllRecords: jest.fn(),
      userSelectAllRecords: jest.fn(),
      getRows: jest.fn(() => selected),
      getRecord: jest.fn(),
      getRecordIndex: jest.fn(() => 0),
      getEditedRecord: jest.fn(),
      getTotalRows: jest.fn(() => 1),
      setEditValue: jest.fn(),
      getEditValues: jest.fn(() => ({})),
      getEditedCell: jest.fn(),
      invalidateCache: jest.fn(),
      fetchData: jest.fn(),
      getCriteria: jest.fn(),
      addSelectedIDsToCriteria: jest.fn(),
      getFieldByColumnName: jest.fn(),
      onDataArrived: jest.fn(),
      onSelectionChanged: jest.fn(),
    } as GridController;
    const gridResolver: GridResolver = jest.fn(() => gridController);
    const body = `(item, view) => {
      view.theForm.getItem('p1').canvas.viewGrid.invalidateCache();
    }`;
    const { change, flush } = setup({ p1: param("p1", body) }, {}, undefined, undefined, gridResolver);

    change("p1", "go");
    flush();

    expect(gridResolver).toHaveBeenCalledWith("p1");
    expect(gridController.invalidateCache).toHaveBeenCalled();
  });

  it("hands the hook the same Classic item across changes of the modal (properties a script set persist)", () => {
    const formHook = renderHook(() => useForm({ defaultValues: { p1: "", p2: "" } }));
    const form = formHook.result.current;
    const seen: unknown[] = [];
    const body = "(item) => { seen.push(item._count); item._count = (item._count ?? 0) + 1; }";
    const parameters = { p1: param("p1", body) };
    const context = withChangeFunctions({ seen });
    renderHook(() =>
      useParameterChangeHooks({
        form,
        parameters,
        context,
        messageBar,
        fieldController: makeController(),
        viewData: { scriptScope: {} },
        enabled: true,
      })
    );

    act(() => form.setValue("p1", "a", { shouldDirty: true }));
    act(() => jest.advanceTimersByTime(300));
    act(() => form.setValue("p1", "b", { shouldDirty: true }));
    act(() => jest.advanceTimersByTime(300));

    expect(seen).toEqual([undefined, 1]);
  });

  describe("OB.OnChangeRegistry", () => {
    const PROCESS_ID = "9BED7889E1034FE68BD85D5D16857320";
    const columnParam = (name: string, dBColumnName: string, body: string | null) =>
      ({ name, dBColumnName, onChangeFunction: changeFunctionOf(name, body) }) as unknown as ProcessParameter;

    /** Mounts the hook with a real OB registry, for the process PROCESS_ID. */
    const mount = (parameters: Record<string, ProcessParameter>, calls: string[]) => {
      const formHook = renderHook(() => useForm({ defaultValues: { p1: "", p2: "" } }));
      const form = formHook.result.current;
      const OB = createOBShim();
      const context = withChangeFunctions({ OB, calls });
      renderHook(() =>
        useParameterChangeHooks({
          form,
          parameters,
          context,
          messageBar,
          viewData: { processDefinition: { id: PROCESS_ID } as never },
          enabled: true,
        })
      );
      const changeAndFlush = (name: string, value: unknown) => {
        act(() => form.setValue(name, value, { shouldDirty: true }));
        act(() => jest.advanceTimersByTime(300));
      };
      return { OB, changeAndFlush };
    };

    const recorder = (calls: string[], name: string, result?: unknown) => () => {
      calls.push(name);
      return result;
    };

    it("fires a function a module registered for a parameter with no dictionary function, by its column", () => {
      const calls: string[] = [];
      const { OB, changeAndFlush } = mount({ p1: columnParam("p1", "c_currency_id", null) }, calls);
      OB.OnChangeRegistry.register(PROCESS_ID, "c_currency_id", recorder(calls, "module"));

      changeAndFlush("p1", "EUR");

      expect(calls).toEqual(["module"]);
    });

    it("runs the dictionary function in sort order with the registered ones, and stops on false", () => {
      const calls: string[] = [];
      const { OB, changeAndFlush } = mount(
        { p1: columnParam("p1", "c_currency_id", "() => { calls.push('dictionary'); }") },
        calls
      );
      OB.OnChangeRegistry.register(PROCESS_ID, "c_currency_id", Object.assign(recorder(calls, "before"), { sort: 10 }));
      OB.OnChangeRegistry.register(
        PROCESS_ID,
        "c_currency_id",
        Object.assign(recorder(calls, "stop", false), { sort: 60 })
      );
      OB.OnChangeRegistry.register(PROCESS_ID, "c_currency_id", recorder(calls, "never"));

      changeAndFlush("p1", "EUR");

      expect(calls).toEqual(["before", "dictionary", "stop"]);
    });

    it("lets a module function registered as 'default' replace the dictionary one", () => {
      const calls: string[] = [];
      const { OB, changeAndFlush } = mount(
        { p1: columnParam("p1", "c_currency_id", "() => { calls.push('dictionary'); }") },
        calls
      );
      OB.OnChangeRegistry.register(PROCESS_ID, "c_currency_id", recorder(calls, "replacement"), "default");

      changeAndFlush("p1", "EUR");

      expect(calls).toEqual(["replacement"]);
    });

    it("does not fire a parameter with no functions", () => {
      const calls: string[] = [];
      const { changeAndFlush } = mount({ p1: columnParam("p1", "c_currency_id", null) }, calls);
      changeAndFlush("p1", "EUR");
      expect(calls).toEqual([]);
    });
  });
});
