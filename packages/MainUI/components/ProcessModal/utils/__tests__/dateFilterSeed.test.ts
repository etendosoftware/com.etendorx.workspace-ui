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

import { parseFilterSeedDate, toDateFilterSeedValue } from "../dateFilterSeed";

const CONTEXT_DUE_DATE = "24-11-2026";
const ISO_DUE_DATE = "2026-11-24";

const toISO = (date: Date | null) =>
  date &&
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

describe("parseFilterSeedDate", () => {
  it.each([
    [CONTEXT_DUE_DATE, ISO_DUE_DATE],
    [` ${CONTEXT_DUE_DATE} `, ISO_DUE_DATE],
    ["05-03-2026", "2026-03-05"],
    [ISO_DUE_DATE, ISO_DUE_DATE],
    ["2026-11-24T10:20:00", ISO_DUE_DATE],
    [new Date(2026, 10, 24), ISO_DUE_DATE],
  ])("reads %p as %p, regardless of the browser locale", (value, expected) => {
    expect(toISO(parseFilterSeedDate(value))).toBe(expected);
  });

  it.each(["31-02-2026", "11/24/2026", "not a date", "", null, undefined, 20261124])("rejects %p", (value) => {
    expect(parseFilterSeedDate(value)).toBeNull();
  });
});

describe("toDateFilterSeedValue", () => {
  it.each([
    ["lessOrEqual", ` - ${ISO_DUE_DATE}`],
    ["greaterOrEqual", `${ISO_DUE_DATE} - `],
    ["equals", ISO_DUE_DATE],
    [undefined, ISO_DUE_DATE],
    [null, ISO_DUE_DATE],
  ])("seeds operator %p as %p", (operator, expected) => {
    expect(toDateFilterSeedValue(operator, CONTEXT_DUE_DATE)).toBe(expected);
  });

  it.each([
    ["notEqual", CONTEXT_DUE_DATE],
    ["constructor", CONTEXT_DUE_DATE],
    ["lessOrEqual", "31-02-2026"],
    ["lessOrEqual", ""],
  ])("does not seed operator %p with value %p", (operator, value) => {
    expect(toDateFilterSeedValue(operator, value)).toBeUndefined();
  });
});
