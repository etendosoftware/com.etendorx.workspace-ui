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

/** Format of the installation, used when the regional settings of the browser cannot be read (as Classic does). */
export const INSTALLATION_LOCALE = "en-US";

/**
 * Locale that decides the date, time and number conventions of the whole interface: the regional settings of the
 * user's browser (order and separator of a date, 12 or 24 hour clock, decimal and grouping symbols). It is not the
 * language of the session, which only chooses the texts.
 */
export const getRegionalLocale = (): string => {
  const candidates = typeof navigator === "undefined" ? [] : [...(navigator.languages ?? []), navigator.language];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (Intl.NumberFormat.supportedLocalesOf(candidate).length > 0) return candidate;
    } catch {
      // A malformed tag is skipped: the next candidate or the installation format applies.
    }
  }
  return INSTALLATION_LOCALE;
};

const readSymbol = (type: "decimal" | "group", fallback: string): string =>
  new Intl.NumberFormat(getRegionalLocale()).formatToParts(12345.6).find((part) => part.type === type)?.value ??
  fallback;

/** Decimal symbol of the regional settings, for example "," in Spanish (Spain) and "." in English (US). */
export const getRegionalDecimalSeparator = (): string => readSymbol("decimal", ".");

/** Grouping symbol of the regional settings. */
export const getRegionalGroupingSeparator = (): string => readSymbol("group", ",");

export interface FractionDigits {
  minimumFractionDigits: number;
  maximumFractionDigits: number;
}

/** Reference id → kind of number. */
const KIND_BY_REFERENCE: Record<string, string> = {
  "12": "amount",
  "800008": "price",
  "29": "quantity",
  "22": "generalQuantity",
  "800019": "generalQuantity",
  "11": "integer",
};

/** Decimals of each kind of number in the default `Format.xml` of Classic. */
const DEFAULT_DECIMALS: Record<string, FractionDigits> = {
  amount: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  price: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  quantity: { minimumFractionDigits: 0, maximumFractionDigits: 3 },
  generalQuantity: { minimumFractionDigits: 0, maximumFractionDigits: 6 },
  integer: { minimumFractionDigits: 0, maximumFractionDigits: 0 },
};

const OTHER_DECIMALS: FractionDigits = { minimumFractionDigits: 0, maximumFractionDigits: 2 };

/** Decimals of a Java number mask: the zeros after the point are the minimum, every digit symbol the maximum. */
export const parseMaskDecimals = (mask: string): FractionDigits => {
  // Only the positive sub-pattern counts, and a quoted literal is text, not digits
  const positive = (mask.split(";")[0] ?? "").replace(/'[^']*'/g, "");
  const point = positive.indexOf(".");
  if (point === -1) return { minimumFractionDigits: 0, maximumFractionDigits: 0 };
  const decimals = /^[0#]*/.exec(positive.slice(point + 1))?.[0] ?? "";
  return {
    minimumFractionDigits: (decimals.match(/0/g) ?? []).length,
    maximumFractionDigits: decimals.length,
  };
};

let installationDecimals: Record<string, FractionDigits> = {};

/** Keeps the number masks of the installation (`Format.xml`) the server sent; a kind it did not send keeps Classic's default. */
export const setInstallationMasks = (masks: Record<string, string> | null | undefined): void => {
  installationDecimals = {};
  for (const [kind, mask] of Object.entries(masks ?? {})) {
    if (kind in DEFAULT_DECIMALS && typeof mask === "string" && mask.trim()) {
      installationDecimals[kind] = parseMaskDecimals(mask);
    }
  }
};

/**
 * Number of decimals of each kind of number. They come from the installation configuration, as in Classic
 * (`Format.xml`); without it, from its default: amounts and prices 2, quantities up to 3, general quantities and
 * numbers up to 6, integers 0.
 */
export const getDecimalsByReference = (reference?: string): FractionDigits => {
  const kind = reference ? KIND_BY_REFERENCE[reference] : undefined;
  if (!kind) return OTHER_DECIMALS;
  return installationDecimals[kind] ?? DEFAULT_DECIMALS[kind];
};
