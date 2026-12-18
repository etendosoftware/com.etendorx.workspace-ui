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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import translations, { DEFAULT_LANGUAGE } from "../index";

describe("locales/index", () => {
  it("should export DEFAULT_LANGUAGE as en_US", () => {
    expect(DEFAULT_LANGUAGE).toBe("en_US");
  });

  // Like in Classic, the text in any other language is the backend message of that language, not a catalog of the code
  it("should only have the base catalog, in English", () => {
    expect(Object.keys(translations)).toEqual(["en_US"]);
    expect(typeof translations.en_US).toBe("object");
  });

  it("should have the linked items empty message", () => {
    expect(translations.en_US.forms.sections.noLinkedItems).toEqual(expect.any(String));
    expect(translations.en_US.forms.sections.noLinkedItems).not.toHaveLength(0);
  });

  it("should define the auditTrail and print keys", () => {
    const byName = (a: string, b: string) => a.localeCompare(b);
    expect(Object.keys(translations.en_US.auditTrail).sort(byName)).toEqual([
      "openPopup",
      "popupBlocked",
      "selectOneRecord",
    ]);
    expect(Object.keys(translations.en_US.print).sort(byName)).toEqual(["openPopup", "popupBlocked"]);
  });
});
