import type { Column } from "../../api/types";
import { LegacyColumnFilterUtils } from "../search-utils";

const dateColumn = {
  id: "orderDate",
  columnName: "orderDate",
  name: "Order Date",
  type: "date",
  reference: "15",
} as unknown as Column;
const textColumn = {
  id: "documentNo",
  columnName: "documentNo",
  name: "Document No.",
  type: "string",
} as unknown as Column;

const build = (value: unknown, column: Column = dateColumn) =>
  LegacyColumnFilterUtils.createColumnFilterCriteria([{ id: column.columnName, value }], [column]);

describe("date column filter with relative dates", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 16, 15, 30));
  });
  afterEach(() => jest.useRealTimers());

  it("filters a range of relative dates as the same range of fixed days", () => {
    expect(build("@-7d - @today")).toEqual(build("2026-12-09 - 2026-12-16"));
    expect(build("@-7d - @today")).not.toHaveLength(0);
  });

  it("filters one relative date as that day", () => {
    expect(build("@today")).toEqual(build("2026-12-16"));
    expect(build("@yesterday")).toEqual(build("2026-12-15"));
  });

  it("accepts a relative date in only one end, or mixed with a fixed date", () => {
    expect(build("@-1m - ")).toEqual(build("2026-11-16 - "));
    expect(build(" - @+2w")).toEqual(build(" - 2026-12-30"));
    expect(build("2026-01-01 - @today")).toEqual(build("2026-01-01 - 2026-12-16"));
  });

  it("follows the current day: the same saved value filters another day tomorrow", () => {
    const today = build("@-7d - @today");
    jest.setSystemTime(new Date(2026, 11, 17, 9, 0));
    const tomorrow = build("@-7d - @today");

    expect(tomorrow).toEqual(build("2026-12-10 - 2026-12-17"));
    expect(tomorrow).not.toEqual(today);
  });

  it("keeps working with the values of the views saved before", () => {
    const criteria = build("2026-12-01 - 2026-12-31");
    expect(criteria).toEqual([
      { fieldName: "orderDate", operator: "greaterOrEqual", value: "2026-12-01" },
      { fieldName: "orderDate", operator: "lessOrEqual", value: "2026-12-31" },
    ]);
  });

  it("does not touch the text of a column that is not a date", () => {
    expect(build("@today", textColumn)).toEqual(build("@today ", textColumn));
    const [criteria] = build("@today", textColumn);
    expect(criteria).toMatchObject({ fieldName: "documentNo", value: "@today" });
  });
});
