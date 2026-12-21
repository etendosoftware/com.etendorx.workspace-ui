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

import { unquote } from "@/utils/window/linkCriteria";
import { COMMAND_NEW } from "@/utils/window/constants";

/** How a link opens its tab, besides its record. */
export interface RecordLinkView {
  /** Opens a new record of the top tab instead of an existing one (classic `command = "NEW"`). */
  opensNewRecord?: boolean;
  /** Filter of the grid of the tab, as it came (see `parseLinkCriteria`). */
  criteria?: unknown;
}

/** Record a link of a server message opens. Without `recordId` the tab opens in its grid, as in classic. */
export interface RecordLinkTarget extends RecordLinkView {
  tabId: string;
  recordId?: string;
  /** Going back to the grid shows its normal list, not only the opened record (classic `direct = false`). */
  opensFullList?: boolean;
}

const OPEN_DIRECT_TAB_CALL = "OB.Utilities.openDirectTab(";
/** A whole text between quotes, whose commas and brackets do not separate arguments, or one character. */
const TOKENS = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[\s\S]/g;
const NESTING: Record<string, number> = { "(": 1, "[": 1, "{": 1, ")": -1, "]": -1, "}": -1 };
/** Values of an argument the caller leaves out to pass a later one. */
const OMITTED_VALUES = new Set(["", "null", "undefined"]);

/** Whether a text calls the classic function that opens a record. */
export const hasOpenDirectTabCall = (text: string): boolean => text.includes(OPEN_DIRECT_TAB_CALL);

/** Arguments of the call as they are written, or `undefined` without a complete call. Nothing is evaluated. */
function readArguments(script: string): string[] | undefined {
  const callStart = script.indexOf(OPEN_DIRECT_TAB_CALL);
  if (callStart < 0) return undefined;

  const args = [""];
  let depth = 0;
  for (const [token] of script.slice(callStart + OPEN_DIRECT_TAB_CALL.length).matchAll(TOKENS)) {
    if (depth === 0 && token === ")") return args;
    if (depth === 0 && token === ",") {
      args.push("");
      continue;
    }
    depth += NESTING[token] ?? 0;
    args[args.length - 1] += token;
  }
  return undefined;
}

/** An id without its quotes and, as classic `removeFragment`, without its `#` fragment. */
function readId(argument = ""): string | undefined {
  const id = argument.replaceAll(/["'\s]/g, "").split("#")[0];
  return OMITTED_VALUES.has(id) ? undefined : id;
}

/** The criteria as it is written, without its quotes when it is a text. */
function readCriteria(argument = ""): string | undefined {
  const criteria = unquote(argument.trim());
  return OMITTED_VALUES.has(criteria) ? undefined : criteria;
}

/**
 * Reads the target of a classic `OB.Utilities.openDirectTab(tabId, recordId, command, position, criteria, direct,
 * urlParams)` call without running it.
 *
 * @param script - Script of a link
 * @returns The target, or `undefined` when the script is anything else
 */
export function parseOpenDirectTabCall(script: string): RecordLinkTarget | undefined {
  const args = readArguments(script);
  if (!args) return undefined;

  const [tabId, recordId, command, , criteria, direct] = args;
  return {
    tabId: readId(tabId) ?? "",
    recordId: readId(recordId),
    opensNewRecord: readId(command) === COMMAND_NEW,
    criteria: readCriteria(criteria),
    opensFullList: direct?.trim() === "false",
  };
}
