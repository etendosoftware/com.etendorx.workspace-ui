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
 * Which processes of an installation still have to be migrated: the JavaScript functions the Application Dictionary
 * names for its Defined Processes, against the functions the modules' `newui` files define. It reads the dictionary
 * the modules export (`src-db/database/sourcedata`), never the database.
 *
 * For every function that is missing it finds the classic UI file that has it and estimates the work, from what the
 * function and its helpers use. A static scan: an estimate to plan the migration, not a proof.
 */

import { missingUses, moduleNamespaces } from "./apiInventory";
import { UNSUPPORTED_ISC_RULE, lintModuleSource, stripCommentsAndStrings } from "./apiUsage";
import type { ClassicFile } from "./sources";

/** A row of an exported dictionary table: column name → value. Empty columns are not exported. */
export type DictionaryRow = Readonly<Record<string, string>>;

/** The exported tables that name JavaScript functions, or that link a grid parameter with its window. */
export const DICTIONARY_TABLES = [
  "OBUIAPP_PROCESS",
  "OBUIAPP_PARAMETER",
  "OBUIAPP_REF_WINDOW",
  "AD_TAB",
  "AD_FIELD",
] as const;
export type DictionaryTable = (typeof DICTIONARY_TABLES)[number];

/** The exported dictionary of one module. */
export interface ModuleDictionary {
  module: string;
  tables: Partial<Record<DictionaryTable, DictionaryRow[]>>;
}

/** The work a function needs, from the least to the most. */
export const EFFORTS = ["direct", "rewrite", "component", "blocked"] as const;
export type Effort = (typeof EFFORTS)[number];

/** A function the dictionary names that no `newui` file defines. */
export interface PendingFunction {
  name: string;
  /** The dictionary field that names it, with its parameter or column. */
  field: string;
  /** The classic UI file that defines it (`<module>/<path>`), or undefined when none does. */
  file?: string;
  effort?: Effort;
  /** SmartClient methods to replace, SmartClient classes to rebuild and APIs the New UI does not offer yet. */
  methods: string[];
  classes: string[];
  missingApis: string[];
}

export interface PendingProcess {
  id: string;
  name: string;
  module: string;
  effort: Effort;
  functions: PendingFunction[];
}

/** A function named by a tab or a field of a window, not by a process. */
export interface WindowFunction {
  name: string;
  field: string;
  module: string;
}

export interface PendingReport {
  /** Processes with functions to migrate, the simplest first. */
  processes: PendingProcess[];
  /** Names no file defines, classic nor New UI: a wrong name in the dictionary, or a module that is not installed. */
  notFound: Array<PendingFunction & { process: string; module: string }>;
  /** Functions of windows, which the migration of processes does not cover. */
  windows: WindowFunction[];
  /** Process functions the `newui` files already define. */
  migrated: number;
}

const MANUAL_PATTERN = "M";
const PROCESS_FIELDS = {
  ON_LOAD_FUNCTION: "On Load Function",
  CLIENTSIDEVALIDATION: "Client Side Validation",
  ON_REFRESH_FUNCTION: "On Refresh Function",
};
const PARAMETER_FIELDS = { ONCHANGEFUNCTION: "On Change Function", ONGRIDLOADFUNCTION: "On Grid Load Function" };
const TAB_FIELDS = {
  EM_OBUIAPP_SELECTION: "Selection Function",
  EM_OBUIAPP_NEWFN: "New Function",
  EM_OBUIAPP_REMOVEFN: "Remove Function",
};
const FIELD_FIELDS = { EM_OBUIAPP_VALIDATOR: "Validator", ONCHANGEFUNCTION: "On Change Function" };

/** A function name of the dictionary and the process that uses it (none for a window that is not a grid parameter). */
interface Binding {
  name: string;
  field: string;
  module: string;
  processId?: string;
}

interface OwnedRow {
  module: string;
  row: DictionaryRow;
}

const ROW_VALUE = /<(\w+)><!\[CDATA\[([\s\S]*?)\]\]><\/\1>/g;

/** The active rows of an exported table. Each line of the file starts with the row id in a comment. */
export function parseDictionaryTable(xml: string, table: DictionaryTable): DictionaryRow[] {
  return xml
    .split(`<${table}>`)
    .slice(1)
    .map((row) => {
      const [content] = row.split(`</${table}>`);
      return Object.fromEntries([...content.matchAll(ROW_VALUE)].map((match) => [match[1], match[2]]));
    })
    .filter((row) => row.ISACTIVE !== "N");
}

function ownedRows(dictionary: readonly ModuleDictionary[], table: DictionaryTable): OwnedRow[] {
  return dictionary.flatMap(({ module, tables }) => (tables[table] ?? []).map((row) => ({ module, row })));
}

/** The functions a row names, through the given columns. */
function rowBindings(
  { module, row }: OwnedRow,
  columns: Readonly<Record<string, string>>,
  owner: string | undefined,
  processId?: string
): Binding[] {
  return Object.entries(columns)
    .filter(([column]) => row[column]?.trim())
    .map(([column, label]) => ({
      name: row[column].trim(),
      field: owner ? `${label} (${owner})` : label,
      module,
      processId,
    }));
}

/** The processes that show each window as a grid parameter: window id → process ids. */
function gridWindows(dictionary: readonly ModuleDictionary[]): Map<string, Set<string>> {
  const windowOfReference = new Map(
    ownedRows(dictionary, "OBUIAPP_REF_WINDOW").map(({ row }) => [row.AD_REFERENCE_ID, row.AD_WINDOW_ID])
  );
  const processes = new Map<string, Set<string>>();
  for (const { row } of ownedRows(dictionary, "OBUIAPP_PARAMETER")) {
    const window = windowOfReference.get(row.AD_REFERENCE_VALUE_ID);
    if (window && row.OBUIAPP_PROCESS_ID) {
      processes.set(window, (processes.get(window) ?? new Set()).add(row.OBUIAPP_PROCESS_ID));
    }
  }
  return processes;
}

/** Every function name of the dictionary, once per process that uses it. */
function dictionaryBindings(dictionary: readonly ModuleDictionary[]): Binding[] {
  const processes = ownedRows(dictionary, "OBUIAPP_PROCESS").flatMap((owned) => [
    ...rowBindings(owned, PROCESS_FIELDS, undefined, owned.row.OBUIAPP_PROCESS_ID),
    ...(owned.row.UIPATTERN === MANUAL_PATTERN
      ? rowBindings(owned, { CLASSNAME: HANDLER_FIELD }, undefined, owned.row.OBUIAPP_PROCESS_ID)
      : []),
  ]);
  const parameters = ownedRows(dictionary, "OBUIAPP_PARAMETER").flatMap((owned) =>
    rowBindings(owned, PARAMETER_FIELDS, owned.row.NAME, owned.row.OBUIAPP_PROCESS_ID)
  );
  const windows = gridWindows(dictionary);
  const tabs = ownedRows(dictionary, "AD_TAB");
  const windowOfTab = new Map(tabs.map(({ row }) => [row.AD_TAB_ID, row.AD_WINDOW_ID]));
  const ofWindow = (bindings: Binding[], window: string | undefined): Binding[] => {
    const users = [...(windows.get(window ?? "") ?? [])];
    return users.length > 0
      ? bindings.flatMap((binding) => users.map((processId) => ({ ...binding, processId })))
      : bindings;
  };
  return [
    ...processes,
    ...parameters,
    ...tabs.flatMap((owned) => ofWindow(rowBindings(owned, TAB_FIELDS, owned.row.NAME), owned.row.AD_WINDOW_ID)),
    ...ownedRows(dictionary, "AD_FIELD").flatMap((owned) =>
      ofWindow(rowBindings(owned, FIELD_FIELDS, owned.row.NAME), windowOfTab.get(owned.row.AD_TAB_ID))
    ),
  ];
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

const OPENING = new Set(["(", "[", "{"]);
const CLOSING = new Set([")", "]", "}"]);

/** The end of the expression or function that starts at `index`: its closing brace, or the `;` or `,` after it. */
function expressionEnd(code: string, index: number): number {
  let depth = 0;
  for (let position = index; position < code.length; position++) {
    const character = code[position];
    if (OPENING.has(character)) {
      depth += 1;
    } else if (CLOSING.has(character)) {
      depth -= 1;
      if (depth < 0 || (depth === 0 && character === "}")) {
        return position + 1;
      }
    } else if (depth === 0 && (character === ";" || character === ",")) {
      return position;
    }
  }
  return code.length;
}

/** The code a pattern defines: from the end of the match to the end of the function. */
function definitionAt(code: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(code);
  if (!match) {
    return undefined;
  }
  const start = match.index + match[0].length;
  return code.slice(start, expressionEnd(code, start));
}

/** The definition of a member inside an object literal or on any object of the code. */
function memberDefinition(code: string, member: string): string | undefined {
  const name = escapeRegExp(member);
  const functionValue = String.raw`(?=\s*(?:async\s*)?(?:function\b|\(|[\w$]+\s*=>))`;
  return (
    definitionAt(code, new RegExp(String.raw`(?<![\w$.])${name}\s*:${functionValue}`)) ??
    definitionAt(code, new RegExp(String.raw`\.${name}\s*=(?!=)`)) ??
    definitionAt(code, new RegExp(String.raw`(?<![\w$.])${name}(?=\s*\([^()]*\)\s*\{)`))
  );
}

/**
 * The code of the function a dictionary name points to (`OB.ACME.Invoice.onLoad`), or undefined when the code does
 * not define it. It understands `OB.ACME.Invoice.onLoad = …`, the member of `OB.ACME.Invoice = { … }` and a member
 * set through another variable, when the code names its namespace.
 *
 * @param code code without comments and strings
 */
export function findDefinition(code: string, name: string): string | undefined {
  const direct = definitionAt(code, new RegExp(String.raw`(?<![\w$.])${escapeRegExp(name)}\s*=(?!=)`));
  if (direct !== undefined) {
    return direct;
  }
  const namespace = name.slice(0, Math.max(name.lastIndexOf("."), 0));
  const member = name.slice(name.lastIndexOf(".") + 1);
  if (!namespace) {
    return definitionAt(code, new RegExp(String.raw`\bfunction\s+${escapeRegExp(member)}\b`));
  }
  const literal = definitionAt(
    code,
    new RegExp(String.raw`(?<![\w$.])${escapeRegExp(namespace)}\s*=(?=\s*\{\s*[\w$])`)
  );
  if (literal !== undefined) {
    return memberDefinition(literal, member);
  }
  return code.includes(namespace) ? memberDefinition(code, member) : undefined;
}

interface ScannedFile {
  name: string;
  code: string;
}

const IDENTIFIER = /[A-Za-z_$][\w$]*/g;
const DECLARED_FUNCTION = /\bfunction\s+([\w$]+)/g;
/** A name that receives a value: a variable, a property or a member of an object literal. */
const ASSIGNED_NAME = /(?<![\w$])([\w$]+)\s*[:=]\s*/g;
const FUNCTION_VALUE = /^(?:async\s*)?(?:function\b|\([^()]*\)\s*=>)/;

/** The functions a file defines, by their last name: its helpers. */
function fileFunctions(code: string): Map<string, string> {
  const endOf = (match: RegExpMatchArray) => (match.index ?? 0) + match[0].length;
  const declared = [...code.matchAll(DECLARED_FUNCTION)];
  const assigned = [...code.matchAll(ASSIGNED_NAME)].filter((match) => FUNCTION_VALUE.test(code.slice(endOf(match))));
  // In the order of the file: the last definition of a name is the one that counts.
  const definitions = [...declared, ...assigned].sort((a, b) => endOf(a) - endOf(b));
  return new Map(definitions.map((match) => [match[1], code.slice(endOf(match), expressionEnd(code, endOf(match)))]));
}

/** A function with the helpers of its file it reaches, directly or through another helper. */
function withHelpers(body: string, functions: ReadonlyMap<string, string>): string {
  const reached = new Set<string>();
  const queue = [body];
  const parts: string[] = [];
  for (let part = queue.pop(); part !== undefined; part = queue.pop()) {
    parts.push(part);
    for (const [identifier] of part.matchAll(IDENTIFIER)) {
      const helper = functions.get(identifier);
      if (helper !== undefined && !reached.has(identifier)) {
        reached.add(identifier);
        queue.push(helper);
      }
    }
  }
  return parts.join("\n");
}

/** A property a script sets on an object of the platform (`grid.isReady = true`): its own state, kept by the New UI. */
const OWN_PROPERTY = /\.([A-Za-z_$][\w$]*)\s*=(?![=>])(?!\s*(?:async\s+)?function\b)/g;
/** The style names of the classic UI skin: the New UI has its own look. */
const STYLES_PREFIX = "OB.Styles.";
/** The loading image of a waiting prompt: the New UI prompt shows its own, so only the text is kept. */
const PROMPT_IMAGE = /\bisc\.Canvas\.imgHTML\b/g;
/** A popup the function builds with the DOM, without SmartClient. */
const DOM_POPUP = /\bdocument\.createElement\b/;
const HANDLER_FIELD = "Handler";
/** The second argument of the handler of a manual process, usually named `view`, is the window of the launching tab. */
const HANDLER_VIEW_APIS: ReadonlySet<string> = new Set([
  "view.view",
  "view.activeView",
  "view.getProcessOwnerView",
  "view.getView",
  "view.openProcess",
  "view.refresh",
]);

/** The properties the scripts of the installation set themselves. */
function ownProperties(files: readonly string[]): Set<string> {
  return new Set(files.flatMap((code) => [...code.matchAll(OWN_PROPERTY)].map((match) => match[1])));
}

const unique = (values: readonly string[]): string[] => [...new Set(values)].sort((a, b) => (a < b ? -1 : 1));
const ISC_PREFIX = "isc.";
const SMARTCLIENT_RULE_PREFIX = "smartclient-";

function effortOf(methods: readonly string[], classes: readonly string[], missingApis: readonly string[]): Effort {
  if (missingApis.length > 0) {
    return "blocked";
  }
  if (classes.length > 0) {
    return "component";
  }
  return methods.length > 0 ? "rewrite" : "direct";
}

/** What a function uses that does not work in the New UI as it is, and the work it takes. */
function analyze(
  code: string,
  namespaces: ReadonlySet<string>,
  properties: ReadonlySet<string>
): Required<Pick<PendingFunction, "effort" | "methods" | "classes" | "missingApis">> {
  const missing = unique(missingUses(code.replace(PROMPT_IMAGE, ""), namespaces));
  const classes = missing.filter((api) => api.startsWith(ISC_PREFIX));
  if (DOM_POPUP.test(code)) {
    classes.push("document.createElement");
  }
  const missingApis = missing.filter(
    (api) =>
      !api.startsWith(ISC_PREFIX) &&
      !api.startsWith(STYLES_PREFIX) &&
      !(!api.startsWith("OB.") && properties.has(api.slice(api.indexOf(".") + 1)))
  );
  const methods = unique(
    lintModuleSource(code, "")
      .filter((issue) => issue.rule !== UNSUPPORTED_ISC_RULE)
      .map((issue) => issue.rule.slice(SMARTCLIENT_RULE_PREFIX.length))
  );
  if (code.search(PROMPT_IMAGE) >= 0) {
    methods.push("isc.Canvas.imgHTML");
  }
  return { effort: effortOf(methods, classes, missingApis), methods, classes, missingApis };
}

/** The function as a dictionary field uses it: the handler of a manual process has more on its `view`. */
function withField(found: Omit<PendingFunction, "field">, field: string): PendingFunction {
  if (field !== HANDLER_FIELD || !found.effort) {
    return { ...found, field };
  }
  const missingApis = found.missingApis.filter((api) => !HANDLER_VIEW_APIS.has(api));
  return { ...found, field, missingApis, effort: effortOf(found.methods, found.classes, missingApis) };
}

const heaviest = (functions: readonly PendingFunction[]): Effort =>
  EFFORTS[Math.max(...functions.map(({ effort }) => (effort ? EFFORTS.indexOf(effort) : 0)))];

/**
 * The processes to migrate.
 *
 * @param dictionary the exported dictionary of every module
 * @param classicFiles the classic UI files of every module
 * @param newuiCode the code of every `newui` file
 */
export function findPendingMigrations(
  dictionary: readonly ModuleDictionary[],
  classicFiles: readonly ClassicFile[],
  newuiCode: readonly string[]
): PendingReport {
  const newui = newuiCode.map(stripCommentsAndStrings);
  const classic: ScannedFile[] = classicFiles.map((file) => ({
    name: `${file.module}/${file.path}`,
    code: stripCommentsAndStrings(file.content),
  }));
  const namespaces = moduleNamespaces(classic.map((file) => file.code));
  const properties = ownProperties(classic.map((file) => file.code));
  const processRows = new Map(
    ownedRows(dictionary, "OBUIAPP_PROCESS").map((owned) => [owned.row.OBUIAPP_PROCESS_ID, owned])
  );
  const isMigrated = memoize((name: string) => newui.some((code) => findDefinition(code, name) !== undefined));
  const locate = memoize((name: string): Omit<PendingFunction, "field"> => {
    for (const file of classic) {
      const body = findDefinition(file.code, name);
      if (body !== undefined) {
        return {
          name,
          file: file.name,
          ...analyze(withHelpers(body, fileFunctions(file.code)), namespaces, properties),
        };
      }
    }
    return { name, methods: [], classes: [], missingApis: [] };
  });

  const report: PendingReport = { processes: [], notFound: [], windows: [], migrated: 0 };
  const processes = new Map<string, PendingProcess>();
  const migrated = new Set<string>();
  for (const { name, field, module, processId } of dictionaryBindings(dictionary)) {
    if (!processId) {
      report.windows.push({ name, field, module });
      continue;
    }
    if (isMigrated(name)) {
      migrated.add(name);
      continue;
    }
    const owner = processRows.get(processId);
    const process = owner?.row.NAME ?? processId;
    const pending = withField(locate(name), field);
    if (!pending.file) {
      report.notFound.push({ ...pending, process, module });
      continue;
    }
    const entry = processes.get(processId) ?? {
      id: processId,
      name: process,
      module: owner?.module ?? module,
      effort: "direct",
      functions: [],
    };
    entry.functions.push(pending);
    processes.set(processId, entry);
  }
  report.migrated = migrated.size;
  report.processes = [...processes.values()]
    .map((process) => ({ ...process, effort: heaviest(process.functions) }))
    .sort(
      (first, second) =>
        EFFORTS.indexOf(first.effort) - EFFORTS.indexOf(second.effort) ||
        first.functions.length - second.functions.length ||
        first.name.localeCompare(second.name)
    );
  return report;
}

function memoize<T>(compute: (name: string) => T): (name: string) => T {
  const results = new Map<string, T>();
  return (name) => {
    if (!results.has(name)) {
      results.set(name, compute(name));
    }
    return results.get(name) as T;
  };
}

/** The report of one module: the processes and functions it names, or whose classic UI file it has. */
export function pendingOfModule(report: PendingReport, module: string): PendingReport {
  return {
    ...report,
    processes: report.processes.filter(
      (process) => process.module === module || process.functions.some(({ file }) => file?.startsWith(`${module}/`))
    ),
    notFound: report.notFound.filter((entry) => entry.module === module),
    windows: report.windows.filter((entry) => entry.module === module),
  };
}

const EFFORT_TITLES: Readonly<Record<Effort, string>> = {
  direct: "DIRECT: nothing that needs a rewrite was found",
  rewrite: "REWRITE: uses SmartClient methods that have a native replacement",
  component: "COMPONENT: builds popups or uses SmartClient classes, to rebuild",
  blocked: "REVIEW: uses members the new UI does not offer, or that belong to other data",
};

function renderFunction({ name, field, file, methods, classes, missingApis }: PendingFunction): string[] {
  const details = [
    ["SmartClient methods", methods],
    ["to rebuild", classes],
    ["to review", missingApis],
  ] as const;
  return [
    `  - ${field}: ${name}`,
    ...(file ? [`      file: ${file}`] : []),
    ...details
      .filter(([, values]) => values.length > 0)
      .map(([label, values]) => `      ${label}: ${values.join(", ")}`),
  ];
}

/** The report as plain text. */
export function renderPending(report: PendingReport): string {
  const lines: string[] = [];
  for (const effort of EFFORTS) {
    const processes = report.processes.filter((process) => process.effort === effort);
    if (processes.length > 0) {
      lines.push(EFFORT_TITLES[effort], "");
      for (const process of processes) {
        lines.push(
          `${process.name} [${process.module}] ${process.id}`,
          ...process.functions.flatMap(renderFunction),
          ""
        );
      }
    }
  }
  if (report.notFound.length > 0) {
    lines.push("NOT FOUND: no file defines these functions (wrong name, or module not installed)", "");
    lines.push(
      ...report.notFound.map(({ name, field, process, module }) => `  - ${process} [${module}], ${field}: ${name}`),
      ""
    );
  }
  if (report.windows.length > 0) {
    lines.push("WINDOWS: functions of window tabs and fields, not covered by the migration of processes", "");
    lines.push(...report.windows.map(({ name, field, module }) => `  - [${module}] ${field}: ${name}`), "");
  }
  const functions = new Set(report.processes.flatMap((process) => process.functions.map(({ name }) => name)));
  lines.push(
    `${report.processes.length} processes to migrate (${functions.size} functions). Already migrated in the installation: ${report.migrated} functions.`
  );
  return lines.join("\n");
}
