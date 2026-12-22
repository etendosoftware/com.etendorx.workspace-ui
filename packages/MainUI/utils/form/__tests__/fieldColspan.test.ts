import { getFieldColspan } from "../fieldColspan";
import { FIELD_REFERENCE_CODES } from "../constants";
import type { Field } from "@workspaceui/api-client/src/api/types";

const makeField = (
  overrides: Partial<Field> & { reference?: string } = {}
): Pick<Field, "obuiappColspan" | "displayedLength" | "column"> => {
  const { reference = "10", ...rest } = overrides;
  return { obuiappColspan: null, displayedLength: 20, column: { reference } as Field["column"], ...rest };
};

describe("getFieldColspan", () => {
  it("takes one column by default", () => {
    expect(getFieldColspan(makeField())).toBe(1);
  });

  it("takes two columns for long text, memo and rich text without an explicit column span", () => {
    expect(getFieldColspan(makeField({ reference: FIELD_REFERENCE_CODES.TEXT_LONG.id }))).toBe(2);
    expect(getFieldColspan(makeField({ reference: FIELD_REFERENCE_CODES.MEMO.id }))).toBe(2);
    expect(getFieldColspan(makeField({ reference: FIELD_REFERENCE_CODES.RICH_TEXT.id }))).toBe(2);
  });

  it("takes two columns when the displayed length is greater than 60", () => {
    expect(getFieldColspan(makeField({ displayedLength: 61 }))).toBe(2);
    expect(getFieldColspan(makeField({ displayedLength: 90 }))).toBe(2);
  });

  it("keeps one column when the displayed length is 60 or less, or missing", () => {
    expect(getFieldColspan(makeField({ displayedLength: 60 }))).toBe(1);
    expect(getFieldColspan(makeField({ displayedLength: undefined }))).toBe(1);
  });

  it("respects an explicit column span over the displayed length and the type", () => {
    expect(getFieldColspan(makeField({ obuiappColspan: 1, displayedLength: 90 }))).toBe(1);
    expect(getFieldColspan(makeField({ obuiappColspan: 1, reference: FIELD_REFERENCE_CODES.MEMO.id }))).toBe(1);
    expect(getFieldColspan(makeField({ obuiappColspan: 3 }))).toBe(3);
  });

  it("never exceeds the columns of the grid", () => {
    expect(getFieldColspan(makeField({ obuiappColspan: 6 }))).toBe(3);
  });

  it("does not widen image or multi selector fields", () => {
    expect(getFieldColspan(makeField({ reference: FIELD_REFERENCE_CODES.IMAGE.id }))).toBe(1);
    expect(getFieldColspan(makeField({ reference: FIELD_REFERENCE_CODES.MULTI_SELECTOR.id }))).toBe(1);
  });
});
