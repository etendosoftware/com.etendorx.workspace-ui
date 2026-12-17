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

import { logger } from "@/utils/logger";
import { parseLinkCriteria, unquote } from "../linkCriteria";

jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn() } }));

/** The criteria of a process that shows the documents it created. */
const CRITERIA = {
  _constructor: "AdvancedCriteria",
  operator: "or",
  criteria: [
    { fieldName: "documentNo", operator: "iEquals", value: "O'Brien: 100%", _constructor: "AdvancedCriteria" },
    { fieldName: "documentNo", operator: "iEquals", value: "50013", _constructor: "AdvancedCriteria" },
  ],
};
const JSON_TEXT = JSON.stringify(CRITERIA);
const SCRIPT = `{_constructor: 'AdvancedCriteria', "operator" : "or", criteria: [
  {fieldName: 'documentNo', operator: 'iEquals', value: 'O\\'Brien: 100%', _constructor: 'AdvancedCriteria'},
  {fieldName: 'documentNo', operator: 'iEquals', value: "50013", _constructor: 'AdvancedCriteria'}
]}`;

describe("parseLinkCriteria", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each<[string, unknown]>([
    ["an object", CRITERIA],
    ["its JSON", JSON_TEXT],
    ["its escaped JSON", encodeURIComponent(JSON_TEXT)],
    ["a script object", SCRIPT],
  ])("reads %s", (_case, criteria) => {
    expect(parseLinkCriteria(criteria)).toEqual(CRITERIA);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("reads the escaped characters as classic, and the values that are not texts", () => {
    const criteria = "%7BfieldName: 'name', operator: 'equals', value: '%u0416%F1', active: true, size: 5%7D";

    expect(parseLinkCriteria(criteria)).toEqual({
      fieldName: "name",
      operator: "equals",
      value: "Жñ",
      active: true,
      size: 5,
    });
  });

  it("joins with `and` the conditions of a group without operator, also inside another group", () => {
    const condition = { fieldName: "documentNo", operator: "iEquals", value: "1" };

    expect(parseLinkCriteria({ criteria: [condition, { criteria: [condition] }] })).toEqual({
      operator: "and",
      criteria: [condition, { operator: "and", criteria: [condition] }],
    });
  });

  it.each([[undefined], [null], [""]])("has no criteria for %p", (criteria) => {
    expect(parseLinkCriteria(criteria)).toBeUndefined();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ["a text that is not an object", "buildCriteria()"],
    ["an object that runs code", "{fieldName: 'name', value: alert(1)}"],
    ["an object without conditions", { name: "A" }],
    ["a group that is not a list", { criteria: "name" }],
  ])("warns about %s and does not apply it", (_case, criteria) => {
    expect(parseLinkCriteria(criteria)).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), criteria);
  });
});

describe("unquote", () => {
  it.each([
    [`'{\\"a\\"}'`, '{"a"}'],
    [`"it's"`, "it's"],
    ["{a: 'b'}", "{a: 'b'}"],
    ["'", "'"],
  ])("reads %s", (text, expected) => {
    expect(unquote(text)).toBe(expected);
  });
});
