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

import type { BaseCriteria, Criteria } from "@workspaceui/api-client/src/api/types";
import { logger } from "@/utils/logger";

/** A character as classic `unescape` reads it: `%7B` or `%u00F1`. */
const ESCAPED_CHARACTER = /%u([\da-f]{4})|%([\da-f]{2})/gi;
/** A quoted text. The group makes `split` keep it, at the odd positions. */
const QUOTED_TEXT = /("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')/;
/** A bare word, with the colon that makes it the key of an object. */
const WORD = /[a-z_$][\w$]*(\s*:)?/gi;
const QUOTES = new Set(["'", '"']);

const isQuoted = (text: string): boolean => text.length > 1 && QUOTES.has(text[0]) && text.endsWith(text[0]);

/** A script text without its quotes and with its escaped characters resolved; any other text as it is. */
export const unquote = (text: string): string =>
  isQuoted(text) ? text.slice(1, -1).replaceAll(/\\([\s\S])/g, "$1") : text;

const unescapeText = (text: string): string =>
  text.replaceAll(ESCAPED_CHARACTER, (_match, unicode?: string, latin?: string) =>
    String.fromCodePoint(Number.parseInt(unicode ?? latin ?? "", 16))
  );

const quoteKeys = (script: string): string =>
  script.replaceAll(WORD, (word, colon?: string) => (colon ? `"${word.slice(0, -colon.length)}":` : word));

/** Writes a script object (`{fieldName: 'name'}`) as JSON: its texts and its keys between double quotes. */
const toJson = (script: string): string =>
  script
    .split(QUOTED_TEXT)
    .map((part, index) => (index % 2 === 1 ? JSON.stringify(unquote(part)) : quoteKeys(part)))
    .join("");

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isCriteria = (value: unknown): value is Criteria =>
  typeof value === "object" &&
  value !== null &&
  ("fieldName" in value || ("criteria" in value && Array.isArray(value.criteria)));

/**
 * Gives `and` to every group of conditions without its own operator, which the server needs and classic adds.
 * Some modules leave it out (Create Order of a quotation).
 */
const completeGroups = (criteria: Criteria): Criteria =>
  "criteria" in criteria
    ? // A group can have other groups inside, although the type only names conditions
      {
        ...criteria,
        operator: criteria.operator ?? "and",
        criteria: criteria.criteria.map(completeGroups) as BaseCriteria[],
      }
    : criteria;

/**
 * Reads the `criteria` argument of classic `openDirectTab`: an object, its JSON (also escaped, as classic
 * accepts) or the script that writes the object. It is always read as data, nothing is evaluated.
 *
 * @param criteria - Argument as it came
 * @returns The criteria, or `undefined` when there is none or it cannot be read
 */
export function parseLinkCriteria(criteria: unknown): Criteria | undefined {
  if (!criteria) return undefined;

  const value =
    typeof criteria === "string" ? (parseJson(criteria) ?? parseJson(toJson(unescapeText(criteria)))) : criteria;
  if (isCriteria(value)) return completeGroups(value);

  logger.warn("[openDirectTab] The criteria could not be read and is not applied:", criteria);
  return undefined;
}
