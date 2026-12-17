import { createOnChangeRegistry, type OnChangeFunction, runOnChangeChain } from "@/utils/ob/onChangeRegistry";
import {
  columnOnChangeChain,
  columnValidatorFor,
  gridRegistryId,
  resolveGridDictionaryHooks,
} from "@/utils/processes/definition/gridDictionaryHooks";
import { HOOK_CONVENTION } from "@/utils/processes/definition/hookConventions";
import type { ColumnOnChange, ColumnValidator } from "@/utils/processes/definition/scriptProxies";

jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));

const PROCESS_ID = "A2C19D0EF6594D14A64BC62E99A89CC3";
const PARAMETER = "grid";
const SELECTION = "OB.RM.RMOrderSelectionChange";
const VALIDATOR = "OB.RM.RMOrderQtyValidate";
const ON_CHANGE = "OB.RM.RMReceiptQtyValuesChange";
const MISSING = "OB.RM.missing";

/** An OB object with the three Classic functions. */
const OB = {
  RM: { RMOrderSelectionChange: jest.fn(), RMOrderQtyValidate: jest.fn(), RMReceiptQtyValuesChange: jest.fn() },
};

const field = (hqlName: string, extra: Record<string, unknown> = {}) => ({ hqlName, ...extra });

const TAB = {
  oBUIAPPSelection: SELECTION,
  fields: {
    returned: field("returned", { obuiappValidator: VALIDATOR, onChangeFunction: ON_CHANGE }),
    uom: field("returnedUOM", { obuiappValidator: MISSING }),
    plain: field("product"),
  },
} as never;

const resolve = (overrides: Record<string, unknown> = {}) => {
  const runner = jest.fn(() => "ran");
  const hooks = resolveGridDictionaryHooks({
    tab: TAB,
    processId: PROCESS_ID,
    parameterName: PARAMETER,
    ob: OB,
    runner,
    ...overrides,
  });
  return { hooks, runner };
};

describe("resolveGridDictionaryHooks", () => {
  it("binds the tab's new-row and remove-row functions by their Classic names", () => {
    const ob = { APRM: { AddPayment: { addNewGLItem: jest.fn() }, deleteRow: jest.fn() } };
    const tab = { fields: {}, oBUIAPPNewFn: "OB.APRM.AddPayment.addNewGLItem", obuiappRemovefn: "OB.APRM.deleteRow" };
    const { hooks, runner } = resolve({ tab, ob });

    hooks.newRow?.("grid");
    hooks.removeRow?.("grid", 2, { id: "R" });

    expect(runner).toHaveBeenCalledWith(
      "onGridNewRow",
      "OB.APRM.AddPayment.addNewGLItem",
      ["grid"],
      HOOK_CONVENTION.CLASSIC
    );
    expect(runner).toHaveBeenCalledWith(
      "onGridRemoveRow",
      "OB.APRM.deleteRow",
      ["grid", 2, { id: "R" }],
      HOOK_CONVENTION.CLASSIC
    );
  });

  it("binds the tab selection function by its Classic name, called with the Classic arguments", () => {
    const { hooks, runner } = resolve();

    expect(hooks.selection?.("grid", "record", true)).toBe("ran");
    expect(runner).toHaveBeenCalledWith(
      "onGridSelection",
      SELECTION,
      ["grid", "record", true],
      HOOK_CONVENTION.CLASSIC
    );
  });

  it("binds column validators and change functions by the column property, when a function implements them", () => {
    const { hooks, runner } = resolve();

    expect([...hooks.validators.keys()]).toEqual(["returned"]);
    expect([...hooks.onChange.keys()]).toEqual(["returned"]);
    hooks.validators.get("returned")?.("item" as never, undefined, 3, {} as never);
    expect(runner).toHaveBeenCalledWith(
      "onCellValidate",
      VALIDATOR,
      ["item", undefined, 3, {}],
      HOOK_CONVENTION.CLASSIC
    );
    hooks.onChange.get("returned")?.("item", "view", "form", "grid");
    expect(runner).toHaveBeenCalledWith(
      "onCellChange",
      ON_CHANGE,
      ["item", "view", "form", "grid"],
      HOOK_CONVENTION.CLASSIC
    );
  });

  it("finds a column function by its metadata key too, which an HQL table names apart from hqlName", () => {
    const tab = { fields: { realpayment: field("realPayment", { onChangeFunction: ON_CHANGE }) } };
    const { hooks, runner } = resolve({ tab });

    expect([...hooks.onChange.keys()]).toEqual(["realpayment", "realPayment"]);
    hooks.onChange.get("realpayment")?.("item", "view", "form", "grid");
    expect(runner).toHaveBeenCalledWith(
      "onCellChange",
      ON_CHANGE,
      ["item", "view", "form", "grid"],
      HOOK_CONVENTION.CLASSIC
    );
  });

  it("binds nothing when the process binds no module scripts, but keeps the registry identity", () => {
    const registry = createOnChangeRegistry();
    const { hooks } = resolve({ ob: undefined, registry });

    expect(hooks.selection).toBeUndefined();
    expect(hooks.validators.size).toBe(0);
    expect(hooks.onChange.size).toBe(0);
    expect(hooks).toMatchObject({
      registryId: gridRegistryId(PROCESS_ID, PARAMETER),
      parameterName: PARAMETER,
      registry,
    });
  });

  it("binds nothing for a tab without functions", () => {
    const { hooks } = resolve({ tab: null });
    expect(hooks.selection).toBeUndefined();
    expect(hooks.validators.size).toBe(0);
  });
});

describe("gridRegistryId", () => {
  it("names a grid by its process and parameter", () => {
    expect(gridRegistryId(PROCESS_ID, PARAMETER)).toBe(`${PROCESS_ID}$${PARAMETER}`);
  });
});

describe("columnOnChangeChain", () => {
  const record =
    (calls: string[], name: string): OnChangeFunction =>
    () => {
      calls.push(name);
    };

  it("runs only the change function a script registered for the column", () => {
    const calls: string[] = [];
    const { hooks } = resolve();
    const explicit = record(calls, "explicit") as unknown as ColumnOnChange;

    runOnChangeChain(columnOnChangeChain(hooks, explicit, "returned"), [null, null, null, null]);

    expect(calls).toEqual(["explicit"]);
  });

  it("runs the registry chain of `<parameter>$<column>` with the dictionary function", () => {
    const calls: string[] = [];
    const registry = createOnChangeRegistry();
    const dictionary = record(calls, "dictionary");
    registry.register(gridRegistryId(PROCESS_ID, PARAMETER), `${PARAMETER}$returned`, record(calls, "module"));
    const hooks = { ...resolve({ registry }).hooks, onChange: new Map([["returned", dictionary]]) };

    runOnChangeChain(columnOnChangeChain(hooks, undefined, "returned"), [null, null, null, null]);

    expect(calls).toEqual(["dictionary", "module"]);
  });

  it("has nothing to run for a column without functions or without hooks", () => {
    expect(columnOnChangeChain(resolve().hooks, undefined, "product")).toEqual([]);
    expect(columnOnChangeChain(undefined, undefined, "product")).toEqual([]);
  });
});

describe("columnValidatorFor", () => {
  it("prefers the validator a script registered, then the dictionary one", () => {
    const { hooks } = resolve();
    const explicit: ColumnValidator = () => true;

    expect(columnValidatorFor(hooks, new Map([["returned", explicit]]), "returned")).toBe(explicit);
    expect(columnValidatorFor(hooks, new Map(), "returned")).toBe(hooks.validators.get("returned"));
    expect(columnValidatorFor(undefined, new Map(), "returned")).toBeUndefined();
  });
});
