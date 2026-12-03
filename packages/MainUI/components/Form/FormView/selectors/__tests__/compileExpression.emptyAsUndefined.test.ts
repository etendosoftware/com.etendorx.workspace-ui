import { compileExpression } from "../BaseSelector";

/**
 * Display logic that compares a field with "undefined" (ETP-6352): Classic reads an empty field as undefined.
 * The example of the ticket is Funds Transfer: "Multiple Rate By" is hidden while the destination account, and
 * so its currency, is empty, and shown only when that account has a different currency.
 */
describe("compileExpression — an empty field is undefined", () => {
  const notUndefined = compileExpression("@CurrencyTo@ != undefined");
  const isUndefined = compileExpression("@CurrencyTo@ == undefined");

  it.each([
    ["an empty string", ""],
    ["null", null],
    ["a missing value", undefined],
  ])("treats %s as undefined", (_label, empty) => {
    const values = { CurrencyTo: empty };

    expect(notUndefined(values, values)).toBe(false);
    expect(isUndefined(values, values)).toBe(true);
  });

  it("treats a chosen value as defined", () => {
    const values = { CurrencyTo: "102" };

    expect(notUndefined(values, values)).toBe(true);
    expect(isUndefined(values, values)).toBe(false);
  });

  it("keeps 0 and false as values, which are not empty", () => {
    expect(notUndefined({ CurrencyTo: 0 }, { CurrencyTo: 0 })).toBe(true);
    expect(notUndefined({ CurrencyTo: false }, { CurrencyTo: false })).toBe(true);
  });

  it("works inside a larger condition, as Multiple Rate By does", () => {
    const multipleRateBy = compileExpression("@CurrencyTo@ != undefined & @CurrencyTo@ != @CurrencyFrom@");

    expect(multipleRateBy({ CurrencyTo: "", CurrencyFrom: "102" }, { CurrencyTo: "", CurrencyFrom: "102" })).toBe(
      false
    );
    expect(multipleRateBy({ CurrencyTo: "100", CurrencyFrom: "102" }, { CurrencyTo: "100", CurrencyFrom: "102" })).toBe(
      true
    );
    expect(multipleRateBy({ CurrencyTo: "102", CurrencyFrom: "102" }, { CurrencyTo: "102", CurrencyFrom: "102" })).toBe(
      false
    );
  });

  it("reads the field the same way when it is spelled as a context property", () => {
    const expression = compileExpression("context.CurrencyTo != undefined");

    expect(expression({ CurrencyTo: "" }, {})).toBe(false);
    expect(expression({ CurrencyTo: "102" }, {})).toBe(true);
  });

  it("does not touch the comparisons with other values", () => {
    const expression = compileExpression("@CurrencyTo@ != null");

    expect(expression({ CurrencyTo: "" }, { CurrencyTo: "" })).toBe(true);
  });
});
