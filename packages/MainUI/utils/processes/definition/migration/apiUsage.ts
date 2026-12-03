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
 * Lint of the New UI module files (`web/<javaPackage>/newui/*.js`) for code that only works on SmartClient.
 *
 * SmartClient adds methods to every JavaScript array and string (`arr.add`, `arr.contains`, `arr.find('id', x)`, ...)
 * and Classic code uses them without noticing. The New UI runs plain JavaScript: those calls throw, or worse,
 * `arr.find('id', x)` runs the native `find` and returns `undefined` without any error. The same holds for any `isc`
 * member other than the dialogs and message bar the New UI offers. Each rule says the native replacement.
 *
 * The same rules are printed as ESLint `no-restricted-syntax` selectors, for the `newui` override of the modules.
 * Used only by the migration tooling, never by the application.
 */

import { SUPPORTED_ISC_MEMBERS } from "../iscSupport";

/** A SmartClient array or string method and its native replacement. */
interface SmartClientMethod {
  method: string;
  replacement: string;
  /** Only a call without arguments is SmartClient (`first()`, `last()`). */
  noArguments?: boolean;
  /** Only a call whose first argument is a string is SmartClient (`find('id', value)`). */
  stringFirstArgument?: boolean;
}

const SMARTCLIENT_METHODS: readonly SmartClientMethod[] = [
  { method: "addList", replacement: "array.push(...items)" },
  { method: "addAt", replacement: "array.splice(index, 0, item)" },
  { method: "removeAt", replacement: "array.splice(index, 1)" },
  { method: "duplicate", replacement: "[...array]" },
  { method: "intersect", replacement: "array.filter((item) => other.includes(item))" },
  { method: "sortByProperty", replacement: "array.sort((a, b) => (a.property > b.property ? 1 : -1))" },
  { method: "getProperty", replacement: "array.map((item) => item.property)" },
  { method: "contains", replacement: "value.includes(item)" },
  { method: "first", replacement: "array[0]", noArguments: true },
  { method: "last", replacement: "array.at(-1)", noArguments: true },
  { method: "find", replacement: "array.find((item) => item.property === value)", stringFirstArgument: true },
  {
    method: "findIndex",
    replacement: "array.findIndex((item) => item.property === value)",
    stringFirstArgument: true,
  },
];

export const UNSUPPORTED_ISC_RULE = "unsupported-isc";

export interface ApiUsageIssue {
  file: string;
  /** 1-based line of the use. */
  line: number;
  rule: string;
  message: string;
}

interface ApiUsageRule {
  id: string;
  pattern: RegExp;
  message: string;
  /** Keeps a match: the isc rule keeps only members the New UI does not offer. */
  accept?: (match: RegExpExecArray) => boolean;
}

function methodPattern({ method, noArguments, stringFirstArgument }: SmartClientMethod): RegExp {
  let argument = "";
  if (noArguments) {
    argument = String.raw`\s*\)`;
  } else if (stringFirstArgument) {
    argument = String.raw`\s*['"\x60]`;
  }
  return new RegExp(String.raw`\.${method}\(${argument}`, "g");
}

const ISC_MEMBERS: ReadonlySet<string> = new Set(SUPPORTED_ISC_MEMBERS);

const ISC_MESSAGE = `the New UI offers only isc.${SUPPORTED_ISC_MEMBERS.join(", isc.")}: the rest is SmartClient`;

function methodMessage({ method, replacement }: SmartClientMethod): string {
  return `.${method}(...) is a SmartClient method: use the native ${replacement}`;
}

export const API_USAGE_RULES: readonly ApiUsageRule[] = [
  ...SMARTCLIENT_METHODS.map((entry) => ({
    id: `smartclient-${entry.method}`,
    pattern: methodPattern(entry),
    message: methodMessage(entry),
  })),
  {
    id: UNSUPPORTED_ISC_RULE,
    pattern: /\bisc\.([A-Za-z_$][\w$]*)/g,
    message: ISC_MESSAGE,
    accept: (match) => !ISC_MEMBERS.has(match[1]),
  },
];

/** The quote characters that open a string, or a template literal. */
const QUOTES = new Set(["'", '"', "`"]);

/** The end of a comment that starts at `index`, or -1 when no comment starts there. */
function commentEnd(code: string, index: number): number {
  if (code.startsWith("//", index)) {
    const end = code.indexOf("\n", index);
    return end < 0 ? code.length : end;
  }
  if (code.startsWith("/*", index)) {
    const end = code.indexOf("*/", index + 2);
    return end < 0 ? code.length : end + 2;
  }
  return -1;
}

/** The position of the quote that closes the string opening at `index`, or the code length when none does. */
function closingQuote(code: string, index: number): number {
  const quote = code[index];
  let position = index + 1;
  while (position < code.length && code[position] !== quote) {
    position += code[position] === "\\" ? 2 : 1;
  }
  return Math.min(position, code.length);
}

/** Blanks a range with spaces, keeping the line breaks so the line numbers stay the same. */
function blank(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

/**
 * The code with its comments and the contents of its strings blanked out (quotes and line breaks are kept), so the
 * rules never match inside a comment or a text. Regular expression literals are not recognized.
 */
export function stripCommentsAndStrings(code: string): string {
  let result = "";
  let index = 0;
  while (index < code.length) {
    const comment = commentEnd(code, index);
    if (comment >= 0) {
      result += blank(code.slice(index, comment));
      index = comment;
    } else if (QUOTES.has(code[index])) {
      const close = closingQuote(code, index);
      result += `${code[index]}${blank(code.slice(index + 1, close))}${code.slice(close, close + 1)}`;
      index = close + 1;
    } else {
      result += code[index];
      index += 1;
    }
  }
  return result;
}

function lineOf(code: string, index: number): number {
  return code.slice(0, index).split("\n").length;
}

/**
 * The uses of SmartClient-only code in a module file.
 *
 * @param code the file's code
 * @param file the file name shown in the issues
 */
export function lintModuleSource(code: string, file: string): ApiUsageIssue[] {
  const scanned = stripCommentsAndStrings(code);
  const issues: ApiUsageIssue[] = [];
  for (const rule of API_USAGE_RULES) {
    for (const match of scanned.matchAll(rule.pattern)) {
      if (!rule.accept || rule.accept(match)) {
        issues.push({ file, line: lineOf(scanned, match.index ?? 0), rule: rule.id, message: rule.message });
      }
    }
  }
  return issues.sort((first, second) => first.line - second.line);
}

/** The ESLint selector of a SmartClient method call. */
function methodSelector({ method, noArguments, stringFirstArgument }: SmartClientMethod): string {
  const call = `CallExpression[callee.property.name='${method}']`;
  if (noArguments) {
    return `${call}[arguments.length=0]`;
  }
  return stringFirstArgument ? `${call}[arguments.0.type='Literal']` : call;
}

/**
 * The same rules as ESLint `no-restricted-syntax` entries, for the `**\/web/*\/newui/*.js` override of a module's
 * `.eslintrc.json`.
 */
export function eslintRestrictedSyntax(): Array<{ selector: string; message: string }> {
  const supported = SUPPORTED_ISC_MEMBERS.join("|");
  return [
    ...SMARTCLIENT_METHODS.map((entry) => ({
      selector: methodSelector(entry),
      message: methodMessage(entry),
    })),
    {
      selector: `MemberExpression[object.name='isc']:not([property.name=/^(${supported})$/])`,
      message: ISC_MESSAGE,
    },
  ];
}
