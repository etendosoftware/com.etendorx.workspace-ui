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

import { createFormat, DEFAULT_GROUPING_SIZE, DEFAULT_NUMERIC_MASK, toLocale } from "../format";

describe("createFormat", () => {
  it("derives the separators of an English (US) browser (decimal '.', grouping ',')", () => {
    const format = createFormat();
    expect(format.defaultDecimalSymbol).toBe(".");
    expect(format.defaultGroupingSymbol).toBe(",");
  });

  it("derives the separators of a Spanish (Spain) browser (decimal ',', grouping '.')", () => {
    const languages = jest.spyOn(window.navigator, "languages", "get").mockReturnValue(["es-ES"]);
    try {
      const format = createFormat();
      expect(format.defaultDecimalSymbol).toBe(",");
      expect(format.defaultGroupingSymbol).toBe(".");
    } finally {
      languages.mockRestore();
    }
  });

  it("exposes the standard grouping size and numeric mask", () => {
    const format = createFormat();
    expect(format.defaultGroupingSize).toBe(DEFAULT_GROUPING_SIZE);
    expect(format.defaultNumericMask).toBe(DEFAULT_NUMERIC_MASK);
  });

  it("falls back to the installation format when the browser gives no regional settings", () => {
    const languages = jest.spyOn(window.navigator, "languages", "get").mockReturnValue([]);
    const language = jest.spyOn(window.navigator, "language", "get").mockReturnValue("");
    try {
      const format = createFormat();
      expect(format.defaultDecimalSymbol).toBe(".");
      expect(format.defaultGroupingSymbol).toBe(",");
    } finally {
      languages.mockRestore();
      language.mockRestore();
    }
  });
});

describe("toLocale", () => {
  it("converts an Etendo language code to a BCP-47 locale, with the default for none", () => {
    expect(toLocale("es_ES")).toBe("es-ES");
    expect(toLocale(null)).toBe("en-US");
  });
});
