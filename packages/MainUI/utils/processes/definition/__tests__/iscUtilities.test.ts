import { addProperties, clone, isA, shallowClone } from "@/utils/processes/definition/iscUtilities";

describe("isA", () => {
  it.each([
    ["Number", 1, "1"],
    ["String", "a", 1],
    ["Boolean", false, "false"],
    ["Function", () => undefined, {}],
    ["Array", [], {}],
    ["Object", {}, null],
    ["Date", new Date(), "2026-12-04"],
    ["RegularExpression", /a/, "a"],
    ["nonemptyString", "a", ""],
  ] as const)("isA.%s accepts its type only", (check, valid, invalid) => {
    expect(isA[check](valid)).toBe(true);
    expect(isA[check](invalid)).toBe(false);
  });

  it("does not take NaN for a number", () => {
    expect(isA.Number(Number.NaN)).toBe(false);
  });

  it("recognizes empty strings and objects", () => {
    expect([null, undefined, ""].every(isA.emptyString)).toBe(true);
    expect(isA.emptyString("a")).toBe(false);
    expect(isA.emptyObject({})).toBe(true);
    expect(isA.emptyObject({ a: 1 })).toBe(false);
    expect(isA.emptyObject([])).toBe(false);
  });
});

describe("addProperties", () => {
  it("copies the properties of each source onto the target and returns it", () => {
    const target = { a: 1 };
    expect(addProperties(target, { b: 2 }, null, { a: 3 })).toBe(target);
    expect(target).toEqual({ a: 3, b: 2 });
  });

  it("starts from a new object without a target", () => {
    expect(addProperties(null, { a: 1 })).toEqual({ a: 1 });
  });
});

describe("clone", () => {
  it("copies arrays, plain objects and dates deeply", () => {
    const date = new Date(2026, 11, 4);
    const original = { list: [{ id: "1" }], when: date };
    const copy = clone(original);

    expect(copy).toEqual(original);
    expect(copy.list).not.toBe(original.list);
    expect(copy.list[0]).not.toBe(original.list[0]);
    expect(copy.when).not.toBe(date);
  });

  it("keeps functions and other values as they are", () => {
    const fn = () => undefined;
    expect(clone(fn)).toBe(fn);
    expect(clone(5)).toBe(5);
  });
});

describe("shallowClone", () => {
  it("copies one level of an array or a plain object", () => {
    const nested = { id: "1" };
    const list = [nested];
    const object = { nested };

    expect(shallowClone(list)).not.toBe(list);
    expect(shallowClone(list)[0]).toBe(nested);
    expect(shallowClone(object)).not.toBe(object);
    expect(shallowClone(object).nested).toBe(nested);
    expect(shallowClone("text")).toBe("text");
  });
});
