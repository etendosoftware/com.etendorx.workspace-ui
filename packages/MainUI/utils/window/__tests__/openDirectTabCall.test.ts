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

import { BUSINESS_PARTNER_TAB_ID as TAB_ID, RECORD_A } from "@/utils/testUtils/serverMessages";
import { hasOpenDirectTabCall, parseOpenDirectTabCall } from "../openDirectTabCall";

const call = (args: string) => `OB.Utilities.openDirectTab(${args})`;
const CRITERIA = `{"criteria":[{"fieldName":"name","operator":"iEquals","value":"A, (B)"}]}`;

describe("parseOpenDirectTabCall", () => {
  const target = { tabId: TAB_ID, recordId: RECORD_A, opensFullList: false, opensNewRecord: false };

  it.each([
    ["single quotes", call(`'${TAB_ID}', '${RECORD_A}'`)],
    ["double quotes and code after it", call(`"${TAB_ID}", "${RECORD_A}"`).concat("; return false;")],
    ["fragments", call(`'${TAB_ID}#x', '${RECORD_A}#y'`)],
    ["the arguments the New UI ignores", call(`'${TAB_ID}', '${RECORD_A}', 'DEFAULT', 3, null, true, {}`)],
  ])("reads a call with %s", (_case, script) => {
    expect(parseOpenDirectTabCall(script)).toEqual(target);
  });

  it.each([
    ["left out", `'${TAB_ID}'`],
    ["null", `'${TAB_ID}', null`],
    ["undefined", `'${TAB_ID}', undefined`],
    ["empty", `'${TAB_ID}', ''`],
  ])("has no record when it is %s", (_case, args) => {
    expect(parseOpenDirectTabCall(call(args))?.recordId).toBeUndefined();
  });

  it.each([
    ["false", "null", true],
    ["false", CRITERIA, true],
    ["true", "null", false],
    ["null", "null", false],
  ])("reads direct = %s after the criteria %s", (direct, criteria, opensFullList) => {
    const script = call(`'${TAB_ID}', '${RECORD_A}', null, null, ${criteria}, ${direct}`);

    expect(parseOpenDirectTabCall(script)).toMatchObject({ ...target, opensFullList });
  });

  it.each([
    ["an object", CRITERIA, CRITERIA],
    ["a text", `'${CRITERIA}'`, CRITERIA],
    ["a text with escaped quotes", `'{"value":"O\\'Brien, S.L."}'`, `{"value":"O'Brien, S.L."}`],
    ["null", "null", undefined],
    ["empty", "''", undefined],
  ])("reads the criteria when it is %s", (_case, argument, criteria) => {
    const script = call(`'${TAB_ID}', null, null, null, ${argument}, false`);

    expect(parseOpenDirectTabCall(script)).toMatchObject({ criteria, opensFullList: true });
  });

  it("asks for a new record only with the NEW command", () => {
    expect(parseOpenDirectTabCall(call(`'${TAB_ID}', null, 'NEW'`))?.opensNewRecord).toBe(true);
    expect(parseOpenDirectTabCall(call(`'${TAB_ID}', null, 'DEFAULT'`))?.opensNewRecord).toBe(false);
  });

  it.each([["window.location.reload()"], [`OB.Utilities.openDirectTab('${TAB_ID}'`], [""]])(
    "does not read %s",
    (script) => {
      expect(parseOpenDirectTabCall(script)).toBeUndefined();
    }
  );
});

describe("hasOpenDirectTabCall", () => {
  it("tells whether the text has the call", () => {
    expect(hasOpenDirectTabCall(call(`'${TAB_ID}'`))).toBe(true);
    expect(hasOpenDirectTabCall("plain text")).toBe(false);
  });
});
