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
 * Inventory of the Classic script API the JavaScript of the modules uses, against the API the New UI offers
 * (`supportedApis.ts`): which `OB.*` paths and which members of `view`, `form`, `item`, `grid` and `isc` a Classic
 * file reaches that the New UI does not have yet, how often and where. It tells which parts of the API to add first
 * so the modules' code can move to the New UI. A static scan: the receivers are recognized by their usual names.
 */

import { stripCommentsAndStrings } from "./apiUsage";
import type { ClassicFile } from "./sources";
import { type ApiReceiver, HOOK_PROVIDED_APIS, SUPPORTED_APIS } from "./supportedApis";

/** The usual names of the objects a Classic script reaches the API through, and the API object each one is. */
const RECEIVERS: Readonly<Record<string, ApiReceiver>> = {
  view: "view",
  form: "form",
  theForm: "form",
  item: "item",
  grid: "grid",
  viewGrid: "grid",
  isc: "isc",
};

const IDENTIFIER = String.raw`[A-Za-z_$][\w$]*`;
const OB_USE = new RegExp(String.raw`\bOB\.(${IDENTIFIER}(?:\.${IDENTIFIER}){0,2})`, "g");
const OB_NAMESPACE_DEFINITION = new RegExp(String.raw`\bOB\.(${IDENTIFIER})\s*=(?!=)`, "g");
const RECEIVER_USE = new RegExp(String.raw`(?<![\w$.])(${Object.keys(RECEIVERS).join("|")})\.(${IDENTIFIER})`, "g");

/** One API a Classic file uses that the New UI does not offer. */
export interface MissingApi {
  api: string;
  uses: number;
  files: string[];
}

const SUPPORTED_OB_PATHS: ReadonlySet<string> = new Set(SUPPORTED_APIS.OB);

/** Whether an `OB.*` path is offered: itself, or under a supported value that has no listed members (a leaf). */
function isSupportedObPath(path: string): boolean {
  if (SUPPORTED_OB_PATHS.has(path)) {
    return true;
  }
  const segments = path.split(".");
  return segments.some((_, index) => {
    const prefix = segments.slice(0, index + 1).join(".");
    return SUPPORTED_OB_PATHS.has(prefix) && !SUPPORTED_APIS.OB.some((entry) => entry.startsWith(`${prefix}.`));
  });
}

/** Prefix of the properties a script adds to the view, form or item itself (kept by the script scopes). */
const SCRIPT_PROPERTY_PREFIX = "_";

function isSupportedMember(receiver: ApiReceiver, member: string): boolean {
  if (member.startsWith(SCRIPT_PROPERTY_PREFIX)) {
    return true;
  }
  const supported: readonly string[] = SUPPORTED_APIS[receiver];
  return supported.includes(member) || (HOOK_PROVIDED_APIS[receiver] ?? []).includes(member);
}

/** The `OB` namespaces the modules define themselves (`OB.APRM = ...`): their members are not platform API. */
export function moduleNamespaces(files: readonly string[]): Set<string> {
  return new Set(files.flatMap((code) => [...code.matchAll(OB_NAMESPACE_DEFINITION)].map((match) => match[1])));
}

/** The missing APIs some code uses, once per use. The code comes without comments and strings. */
export function missingUses(code: string, namespaces: ReadonlySet<string>): string[] {
  const obUses = [...code.matchAll(OB_USE)]
    .map((match) => `OB.${match[1]}`)
    .filter((path) => !namespaces.has(path.split(".")[1]) && !isSupportedObPath(path));
  const receiverUses = [...code.matchAll(RECEIVER_USE)]
    .map((match) => ({ receiver: RECEIVERS[match[1]], member: match[2] }))
    .filter(({ receiver, member }) => !isSupportedMember(receiver, member))
    .map(({ receiver, member }) => `${receiver}.${member}`);
  return [...obUses, ...receiverUses];
}

/**
 * The APIs the Classic files use that the New UI does not offer, the most used first.
 *
 * @param files the Classic JavaScript files of the modules
 */
export function inventoryMissingApis(files: readonly ClassicFile[]): MissingApi[] {
  const scanned = files.map((file) => ({
    name: `${file.module}/${file.path}`,
    code: stripCommentsAndStrings(file.content),
  }));
  const namespaces = moduleNamespaces(scanned.map((file) => file.code));
  const missing = new Map<string, MissingApi>();
  for (const file of scanned) {
    for (const api of missingUses(file.code, namespaces)) {
      const entry = missing.get(api) ?? { api, uses: 0, files: [] };
      entry.uses += 1;
      if (!entry.files.includes(file.name)) {
        entry.files.push(file.name);
      }
      missing.set(api, entry);
    }
  }
  return [...missing.values()].sort((first, second) => second.uses - first.uses || first.api.localeCompare(second.api));
}

/** The inventory as a Markdown table. */
export function renderInventory(missing: readonly MissingApi[]): string {
  const rows = missing.map(
    ({ api, uses, files }) => `| \`${api}\` | ${uses} | ${files.length} | ${files.join(", ")} |`
  );
  return ["| API | Uses | Files | Where |", "|---|---|---|---|", ...rows].join("\n");
}
