import {
  createOnChangeRegistry,
  DEFAULT_ENTRY_ID,
  DICTIONARY_SORT,
  fieldKey,
  type OnChangeFunction,
  runOnChangeChain,
  withDictionaryDefault,
} from "../onChangeRegistry";

const PROCESS_ID = "9BED7889E1034FE68BD85D5D16857320";
const OTHER_PROCESS_ID = "E68790A7B65F4D45AB35E2BAE34C1F39";
const FIELD = "c_currency_id";

/** A change function that records its name in `calls`, optionally returning a value. */
const recorder = (calls: string[], name: string, result?: unknown, sort?: number): OnChangeFunction =>
  Object.assign(
    jest.fn(() => {
      calls.push(name);
      return result;
    }),
    sort === undefined ? {} : { sort }
  );

describe("createOnChangeRegistry", () => {
  it("runs the functions of a field in ascending sort order, 100 by default", () => {
    const calls: string[] = [];
    const registry = createOnChangeRegistry();
    registry.register(PROCESS_ID, FIELD, recorder(calls, "default sort"));
    registry.register(PROCESS_ID, FIELD, recorder(calls, "first", undefined, 10));
    registry.register(PROCESS_ID, FIELD, recorder(calls, "zero", undefined, 0));

    registry.call(PROCESS_ID, FIELD, "view", "form", null);

    expect(calls).toEqual(["zero", "first", "default sort"]);
    expect(registry.getEntries(PROCESS_ID, FIELD)?.[2].sort).toBe(100);
  });

  it("calls each function with the element, view, form and grid", () => {
    const registry = createOnChangeRegistry();
    const fn = jest.fn();
    registry.register(PROCESS_ID, FIELD, fn);
    const item = { name: FIELD };

    registry.call(PROCESS_ID, item, "view", "form", "grid");

    expect(fn).toHaveBeenCalledWith(item, "view", "form", "grid");
  });

  it("replaces the function registered with the same id", () => {
    const calls: string[] = [];
    const registry = createOnChangeRegistry();
    registry.register(PROCESS_ID, FIELD, recorder(calls, "old"), "mine");
    registry.register(PROCESS_ID, FIELD, recorder(calls, "new"), "mine");

    registry.call(PROCESS_ID, FIELD, null, null, null);

    expect(calls).toEqual(["new"]);
  });

  it("keeps the functions of other processes and fields apart", () => {
    const registry = createOnChangeRegistry();
    registry.register(PROCESS_ID, FIELD, jest.fn());

    expect(registry.hasOnChange(PROCESS_ID, FIELD)).toBe(true);
    expect(registry.hasOnChange(OTHER_PROCESS_ID, FIELD)).toBe(false);
    expect(registry.hasOnChange(PROCESS_ID, "other")).toBe(false);
    expect(registry.getEntries(OTHER_PROCESS_ID, FIELD)).toBeUndefined();
  });

  it("finds a grid column's functions by `<parameter>$<column>`, from its item", () => {
    const registry = createOnChangeRegistry();
    registry.register(PROCESS_ID, "order_invoice$amount", jest.fn());

    expect(registry.hasOnChange(PROCESS_ID, { name: "amount", grid: { parameterName: "order_invoice" } })).toBe(true);
  });
});

describe("runOnChangeChain", () => {
  it("stops after a function that returns false", () => {
    const calls: string[] = [];
    runOnChangeChain([recorder(calls, "a", false), recorder(calls, "b")], [null, null, null, null]);
    expect(calls).toEqual(["a"]);
  });

  it("continues after any other result", () => {
    const calls: string[] = [];
    runOnChangeChain([recorder(calls, "a", 0), recorder(calls, "b")], [null, null, null, null]);
    expect(calls).toEqual(["a", "b"]);
  });
});

describe("withDictionaryDefault", () => {
  it("places the dictionary function as 'default' with sort 50, without changing it", () => {
    const calls: string[] = [];
    const dictionary = recorder(calls, "dictionary");
    const chain = withDictionaryDefault(
      [recorder(calls, "after"), recorder(calls, "before", undefined, 20)],
      dictionary
    );

    runOnChangeChain(chain, [null, null, null, null]);

    expect(calls).toEqual(["before", "dictionary", "after"]);
    expect([chain[1].id, chain[1].sort]).toEqual([DEFAULT_ENTRY_ID, DICTIONARY_SORT]);
    expect(dictionary.id).toBeUndefined();
  });

  it("lets a function registered as 'default' replace the dictionary one", () => {
    const calls: string[] = [];
    const replacement = Object.assign(recorder(calls, "replacement"), { id: DEFAULT_ENTRY_ID });

    runOnChangeChain(withDictionaryDefault([replacement], recorder(calls, "dictionary")), [null, null, null, null]);

    expect(calls).toEqual(["replacement"]);
  });

  it("returns the registered functions alone when there is no dictionary function", () => {
    const registered = [jest.fn() as OnChangeFunction];
    expect(withDictionaryDefault(registered)).toEqual(registered);
    expect(withDictionaryDefault(undefined)).toEqual([]);
  });
});

describe("fieldKey", () => {
  it("names a field by its name, or by grid and column", () => {
    expect(fieldKey(FIELD)).toBe(FIELD);
    expect(fieldKey({ name: FIELD })).toBe(FIELD);
    expect(fieldKey({ name: "amount", grid: { parameterName: "glitem" } })).toBe("glitem$amount");
  });
});
