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

import type { Column, EntityData, Field } from "@workspaceui/api-client/src/api/types";
import {
  SUPPORTED_SUMMARY_TYPES,
  type SummaryType,
  isNumericSummaryColumn,
} from "@/components/Table/HeaderContextMenu";
import { formatNumber } from "@/utils";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";

/** Result of each summary function, by column id. */
export type SummaryResult = Record<string, number | string>;

const QUOTES_PATTERN = /(?:^['"])|(?:['"]$)/g;

/**
 * The summary function of a field from its dictionary value (`AD_Field.EM_OBUIAPP_SummaryFn`). Classic quotes the
 * standard names ('sum'); a name of a JavaScript function of its own is not supported and gives no function.
 *
 * @param value - The dictionary value
 * @returns The summary function, or undefined when there is none or it is not a standard one
 */
export function normalizeSummaryFunction(value: string | null | undefined): SummaryType | undefined {
  const name = (value ?? "").trim().replace(QUOTES_PATTERN, "");
  return SUPPORTED_SUMMARY_TYPES.find((type) => type === name);
}

/**
 * The summary functions the dictionary gives the columns of a grid, as classic preloads them in the grid fields.
 *
 * @param fields - The fields of the grid's tab
 * @param allowSummaryFunctions - The tab flag; only `false` disables them (an older backend does not send it)
 * @returns The summary function of each column, by column id (the field name, as `parseColumns` builds it)
 */
export function getFieldSummaryDefaults(
  fields: Record<string, Field> | undefined,
  allowSummaryFunctions: boolean | undefined
): Record<string, SummaryType> {
  const defaults: Record<string, SummaryType> = {};
  if (allowSummaryFunctions === false) {
    return defaults;
  }
  for (const field of Object.values(fields ?? {})) {
    const summaryType = normalizeSummaryFunction(field.obuiappSummaryfn);
    if (summaryType && field.name) {
      defaults[field.name] = summaryType;
    }
  }
  return defaults;
}

/** The numbers among some values (cells left empty or with text are skipped). */
const toNumbers = (values: unknown[]): number[] =>
  values
    .filter((value) => value !== null && value !== undefined && value !== "")
    .map(Number)
    .filter(Number.isFinite);

/** Number of decimals of a number as JavaScript writes it (`34.99` → 2). */
const decimalsOf = (value: number): number => {
  const [, fraction = ""] = String(value).split(".");
  return fraction.length;
};

/**
 * The sum of some numbers without the binary floating point drift (`50 + 34.99` is `84.99`, not
 * `84.99000000000001`): rounded to the most decimals among them.
 */
const sumPrecisely = (numbers: number[]): number => {
  const decimals = Math.max(...numbers.map(decimalsOf));
  const factor = 10 ** decimals;
  return Math.round(numbers.reduce((total, value) => total + value, 0) * factor) / factor;
};

/**
 * The value of a summary function over some rows, as classic computes it on the rows a grid holds.
 *
 * @param type - The summary function
 * @param values - The values of the column in each row
 * @returns The result, or undefined when there is nothing to summarize
 */
export function computeSummary(type: SummaryType, values: unknown[]): number | undefined {
  if (type === "count") {
    return values.length;
  }
  const numbers = toNumbers(values);
  if (numbers.length === 0) {
    return undefined;
  }
  switch (type) {
    case "sum":
      return sumPrecisely(numbers);
    case "avg":
      return sumPrecisely(numbers) / numbers.length;
    case "min":
      return Math.min(...numbers);
    case "max":
      return Math.max(...numbers);
    default:
      return undefined;
  }
}

/**
 * The summary of each column computed on the rows a grid holds (classic Pick and Edit grids compute it in the
 * browser, on the loaded rows with their edits).
 *
 * @param rows - The rows of the grid
 * @param summaries - The summary function of each column, by column id
 * @param columns - The columns of the grid; a column reads its value by its property (`columnName`)
 * @returns The result of each summarized column, by column id
 */
export function computeClientSummaries(
  rows: EntityData[],
  summaries: Record<string, SummaryType>,
  columns: Column[]
): SummaryResult {
  const results: SummaryResult = {};
  for (const [columnId, type] of Object.entries(summaries)) {
    const column = columns.find((candidate) => candidate.id === columnId);
    if (!column) continue;
    const result = computeSummary(
      type,
      rows.map((row) => row[column.columnName])
    );
    if (result !== undefined) {
      results[columnId] = result;
    }
  }
  return results;
}

/**
 * A summary value as the grid shows it: a count as an integer, a numeric column with the format of its cells, and
 * anything else as it comes.
 *
 * @param type - The summary function
 * @param value - The summary value
 * @param column - The summarized column (its type, reference and value format)
 * @param _language - Not used: numbers follow the user's regional settings, as every other number of the UI
 * @returns The text to show
 */
export function formatSummaryValue(
  type: SummaryType,
  value: number | string | null | undefined,
  column: { type?: string; column?: Record<string, string> },
  _language: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return String(value);
  }
  if (type === "count") {
    return formatNumber(numeric, FIELD_REFERENCE_CODES.INTEGER.id);
  }
  if (isNumericSummaryColumn(column)) {
    return formatNumber(numeric, column.column?.reference, column.column?.valueFormat);
  }
  return String(value);
}
