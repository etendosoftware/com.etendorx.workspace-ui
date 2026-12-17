/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import type { Column, Field } from "@workspaceui/api-client/src/api/types";
import {
  computeClientSummaries,
  computeSummary,
  formatSummaryValue,
  getFieldSummaryDefaults,
  normalizeSummaryFunction,
} from "../summaries";

const OUTSTANDING = "Outstanding";
const EXPECTED = "Expected Amount";
const LANGUAGE = "en_US";
const AMOUNT_REFERENCE = "12";

const field = (name: string, obuiappSummaryfn?: string | null) => ({ name, obuiappSummaryfn }) as unknown as Field;
const column = (id: string, columnName: string, type = "amount") =>
  ({ id, columnName, type, column: { reference: AMOUNT_REFERENCE } }) as unknown as Column;

describe("normalizeSummaryFunction", () => {
  it.each([
    ["sum", "sum"],
    ["'avg'", "avg"],
    ['"max"', "max"],
    ["  count  ", "count"],
  ])("reads the standard function %s", (value, expected) => {
    expect(normalizeSummaryFunction(value)).toBe(expected);
  });

  it.each([null, undefined, "", "OB.MyModule.customSummary"])(
    "gives no function for %p (none, or a function of its own, not supported)",
    (value) => {
      expect(normalizeSummaryFunction(value)).toBeUndefined();
    }
  );
});

describe("getFieldSummaryDefaults", () => {
  const fields = {
    outstanding: field(OUTSTANDING, "sum"),
    expected: field(EXPECTED, "'sum'"),
    custom: field("Custom", "OB.custom"),
    plain: field("Plain"),
  };

  it("gives the dictionary function of each field, by column id", () => {
    expect(getFieldSummaryDefaults(fields, true)).toEqual({ [OUTSTANDING]: "sum", [EXPECTED]: "sum" });
  });

  it("treats a missing flag as allowed (an older backend does not send it)", () => {
    expect(getFieldSummaryDefaults(fields, undefined)).toEqual({ [OUTSTANDING]: "sum", [EXPECTED]: "sum" });
  });

  it("gives none when the tab does not allow summary functions, or has no fields", () => {
    expect(getFieldSummaryDefaults(fields, false)).toEqual({});
    expect(getFieldSummaryDefaults(undefined, true)).toEqual({});
  });
});

describe("computeSummary", () => {
  const values = [10, "20.5", null, "", "text", 4];

  it.each([
    ["sum", 34.5],
    ["avg", 11.5],
    ["min", 4],
    ["max", 20.5],
    ["count", 6],
  ] as const)("computes %s on the numbers and counts every row", (type, expected) => {
    expect(computeSummary(type, values)).toBe(expected);
  });

  it("adds decimals without floating point drift", () => {
    expect(computeSummary("sum", [50, 34.99])).toBe(84.99);
    expect(computeSummary("sum", [0.1, 0.2])).toBe(0.3);
  });

  it("gives nothing to show for a numeric function without numbers", () => {
    expect(computeSummary("sum", [null, "text"])).toBeUndefined();
    expect(computeSummary("count", [])).toBe(0);
  });
});

describe("computeClientSummaries", () => {
  const rows = [
    { id: "1", outstanding: 50, expected: 335.27 },
    { id: "2", outstanding: 34.99, expected: 34.99 },
  ];
  const columns = [column(OUTSTANDING, "outstanding"), column(EXPECTED, "expected")];

  it("summarizes each column on the rows the grid holds, by its property", () => {
    expect(computeClientSummaries(rows, { [OUTSTANDING]: "sum", [EXPECTED]: "max" }, columns)).toEqual({
      [OUTSTANDING]: 84.99,
      [EXPECTED]: 335.27,
    });
  });

  it("skips a column that is not in the grid and a summary with nothing to show", () => {
    expect(computeClientSummaries([], { Missing: "sum", [OUTSTANDING]: "avg" }, columns)).toEqual({});
  });
});

describe("formatSummaryValue", () => {
  const amount = column(OUTSTANDING, "outstanding");

  it("formats a numeric column as its cells and a count as an integer", () => {
    expect(formatSummaryValue("sum", 1385.68, amount, LANGUAGE)).toBe("1,385.68");
    expect(formatSummaryValue("count", 3, amount, LANGUAGE)).toBe("3");
  });

  it("shows a non numeric column and a non numeric value as they come", () => {
    expect(formatSummaryValue("max", 7, column("Name", "name", "string"), LANGUAGE)).toBe("7");
    expect(formatSummaryValue("max", "Zeta", amount, null)).toBe("Zeta");
  });

  it.each([null, undefined, ""])("shows nothing for an empty value (%p)", (value) => {
    expect(formatSummaryValue("sum", value, amount, LANGUAGE)).toBe("");
  });
});
