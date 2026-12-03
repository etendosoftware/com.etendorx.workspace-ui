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

/**
 * Reads the New UI process JavaScript stored in the Application Dictionary sources: the configuration script of
 * `com.etendoerp.metadata.template` (`src-db/database/configScript.xml`) and the source data of a module
 * (`src-db/database/sourcedata/OBUIAPP_PROCESS.xml`). Used only by the migration tooling.
 */

import type { HookKind } from "../registryNames";

/** Column holding the module scope (helpers) of a process. */
export const PAYSCRIPT_COLUMN = "EM_ETMETA_PAYSCRIPT_LOGIC";

/** Columns holding a hook, with the hook each one implements. */
export const HOOK_COLUMNS: Readonly<Record<string, HookKind>> = {
  EM_ETMETA_ONLOAD: "onLoad",
  EM_ETMETA_ONPROCESS: "onProcess",
  EM_ETMETA_ON_REFRESH: "onRefresh",
  EM_ETMETA_ON_PARAMETER_CHANGE: "onParameterChange",
  EM_ETMETA_ON_GRID_LOAD: "onGridLoad",
};

/** One value of a column of one record. */
export interface ColumnValue {
  column: string;
  /** Identifier of the record (process or parameter). */
  recordId: string;
  value: string;
}

const COLUMN_DATA_CHANGE = /<columnDataChange\b([^>]*)>([\s\S]*?)<\/columnDataChange>/g;
const NEW_VALUE = /<newValue>([\s\S]*?)<\/newValue>/;
const CDATA = /<!\[CDATA\[([\s\S]*?)\]\]>/g;

function attribute(attributes: string, name: string): string {
  const match = new RegExp(`\\b${name}="([^"]*)"`, "i").exec(attributes);
  return match ? match[1] : "";
}

/** The text of an XML value, joining the CDATA sections a value is split into when it contains `]]>`. */
function textOf(xml: string): string {
  const sections = [...xml.matchAll(CDATA)].map((section) => section[1]);
  return sections.length > 0 ? sections.join("") : "";
}

/**
 * The column changes of a configuration script.
 *
 * @param xml the content of `configScript.xml`
 * @param columns the columns to keep
 * @returns the values in file order; an entry without new value has an empty value
 */
export function parseConfigScript(xml: string, columns: ReadonlySet<string>): ColumnValue[] {
  const values: ColumnValue[] = [];
  for (const [, attributes, body] of xml.matchAll(COLUMN_DATA_CHANGE)) {
    const column = attribute(attributes, "columnname");
    if (!columns.has(column)) {
      continue;
    }
    const newValue = NEW_VALUE.exec(body);
    values.push({ column, recordId: attribute(attributes, "pkRow"), value: newValue ? textOf(newValue[1]) : "" });
  }
  return values;
}

/**
 * The values of some columns in an Application Dictionary source data file, where every line of a record starts
 * with the record identifier as a comment: `<!--ID-->  <COLUMN><![CDATA[value]]></COLUMN>`.
 *
 * @param xml the content of the source data file
 * @param columns the columns to read
 */
export function parseSourceData(xml: string, columns: ReadonlySet<string>): ColumnValue[] {
  const values: ColumnValue[] = [];
  for (const column of columns) {
    const pattern = new RegExp(`<!--([0-9A-F]{32})-->\\s*<${column}>([\\s\\S]*?)</${column}>`, "g");
    for (const [, recordId, body] of xml.matchAll(pattern)) {
      values.push({ column, recordId, value: textOf(body) });
    }
  }
  return values;
}

/** Key of a column value of a record. */
export function valueKey(column: string, recordId: string): string {
  return `${column}:${recordId}`;
}

/**
 * Merges value sources in the order the database applies them: a later source wins, also with an empty value
 * (a configuration script entry that clears a value).
 */
export function mergeValues(...sources: ColumnValue[][]): Map<string, string> {
  const merged = new Map<string, string>();
  for (const source of sources) {
    for (const { column, recordId, value } of source) {
      merged.set(valueKey(column, recordId), value);
    }
  }
  return merged;
}
