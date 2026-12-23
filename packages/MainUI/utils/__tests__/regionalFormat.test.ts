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

import {
  getDecimalsByReference,
  getRegionalDecimalSeparator,
  getRegionalGroupingSeparator,
  getRegionalLocale,
  INSTALLATION_LOCALE,
  parseMaskDecimals,
  setInstallationMasks,
} from "../regionalFormat";

const withBrowser = (languages: string[], language: string, run: () => void) => {
  const list = jest.spyOn(window.navigator, "languages", "get").mockReturnValue(languages);
  const single = jest.spyOn(window.navigator, "language", "get").mockReturnValue(language);
  try {
    run();
  } finally {
    list.mockRestore();
    single.mockRestore();
  }
};

describe("regional settings", () => {
  it("takes the locale of the browser", () => {
    withBrowser(["es-ES", "en-US"], "es-ES", () => {
      expect(getRegionalLocale()).toBe("es-ES");
      expect(getRegionalDecimalSeparator()).toBe(",");
      expect(getRegionalGroupingSeparator()).toBe(".");
    });
    withBrowser(["en-US"], "en-US", () => {
      expect(getRegionalDecimalSeparator()).toBe(".");
      expect(getRegionalGroupingSeparator()).toBe(",");
    });
  });

  it("skips a malformed tag and keeps the next one", () => {
    withBrowser(["not a locale!!", "de-DE"], "en-US", () => {
      expect(getRegionalLocale()).toBe("de-DE");
      expect(getRegionalDecimalSeparator()).toBe(",");
    });
  });

  it("falls back to the installation format when the browser gives nothing usable", () => {
    withBrowser([], "", () => {
      expect(getRegionalLocale()).toBe(INSTALLATION_LOCALE);
      expect(getRegionalDecimalSeparator()).toBe(".");
    });
  });
});

describe("getDecimalsByReference", () => {
  it.each([
    ["12", 2, 2],
    ["800008", 2, 2],
    ["29", 0, 3],
    ["22", 0, 6],
    ["800019", 0, 6],
    ["11", 0, 0],
    [undefined, 0, 2],
  ])("reference %s has %s to %s decimals", (reference, min, max) => {
    expect(getDecimalsByReference(reference)).toEqual({ minimumFractionDigits: min, maximumFractionDigits: max });
  });
});

describe("number masks of the installation", () => {
  afterEach(() => setInstallationMasks(null));

  it("reads the decimals of a Java mask", () => {
    expect(parseMaskDecimals("#,##0.00")).toEqual({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
    expect(parseMaskDecimals("#,##0.###")).toEqual({ minimumFractionDigits: 0, maximumFractionDigits: 3 });
    expect(parseMaskDecimals("#,##0.00;(#,##0.00)")).toEqual({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
    expect(parseMaskDecimals("0.00 '#'")).toEqual({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
    expect(parseMaskDecimals("#,##0.00####")).toEqual({ minimumFractionDigits: 2, maximumFractionDigits: 6 });
    expect(parseMaskDecimals("#,##0")).toEqual({ minimumFractionDigits: 0, maximumFractionDigits: 0 });
  });

  it("uses the mask of the installation for its kind and the default of Classic for the rest", () => {
    setInstallationMasks({ amount: "#,##0.000", quantity: "", unknown: "#.#" });
    expect(getDecimalsByReference("12")).toEqual({ minimumFractionDigits: 3, maximumFractionDigits: 3 });
    expect(getDecimalsByReference("29")).toEqual({ minimumFractionDigits: 0, maximumFractionDigits: 3 });
    expect(getDecimalsByReference("11")).toEqual({ minimumFractionDigits: 0, maximumFractionDigits: 0 });
  });
});
