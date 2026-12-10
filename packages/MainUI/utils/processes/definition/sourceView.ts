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

import type { EntityData, Tab } from "@workspaceui/api-client/src/api/types";
import { buildProcessPayload } from "@/utils";
import type { AncestorSnapshot } from "@/utils/tabDisplayLogic/ancestorSnapshot";

/** The launching tab surfaced to process scripts as `view.sourceView`. */
export type SourceView = Tab & { getContextInfo: GetContextInfo };

/**
 * Classic `getContextInfo(onlySessionProperties, classicMode, forceSettingContextVars, convertToClassicFormat)`. Only
 * `classicMode` changes the result: `false` keys the record values as `@Entity.property@` instead of by input name.
 */
export type GetContextInfo = (
  onlySessionProperties?: boolean,
  classicMode?: boolean,
  forceSettingContextVars?: boolean,
  convertToClassicFormat?: boolean
) => Record<string, unknown>;

/**
 * Builds `view.sourceView`: the tab the process was launched from, plus the
 * classic `getContextInfo()` of its selected record. As in classic
 * `OBStandardView.getContextInfo()`, the context carries the record values by
 * input name, the tab's standard properties (`inpTabId`, `inpwindowId`,
 * `inpKeyName`, …) and the key column by its DB column name (e.g.
 * `Fin_Financial_Account_ID`), which action handlers read from the
 * `context` request parameter. The context is computed on each call.
 *
 * Like Classic, it leaves out the display data of the record (identifiers, list entries, `$ref`): handlers never read
 * it, and scripts send the context in the request URL (Match Statement), where it went over the server's header size
 * limit and the request failed.
 *
 * Classic also adds the auxiliary inputs of the tab's form (`auxInputs`, by their name, e.g. `ReturnLocator`) after
 * the record values; `auxiliaryInputs` are those of the selected record, when the tab has computed them.
 *
 * And, as Classic `getContextInfo` adds `parentView.getContextInfo()` without letting it override the tab's own
 * values, the context of a child tab carries those of the tabs above it (`ancestors`, from the direct parent up to
 * the root): a process launched from an invoice's Payment Plan reads the invoice's `inpgrandtotal`.
 *
 * With `classicMode` false, as Classic, the record values are keyed `@Entity.property@` (Match LC Costs reads
 * `@InvoiceLine.lineNetAmount@`); the auxiliary inputs keep their names.
 */
export function buildSourceView(
  tab: Tab | null | undefined,
  record: Record<string, unknown> | null | undefined,
  auxiliaryInputs?: Record<string, unknown>,
  ancestors?: AncestorSnapshot[]
): SourceView | undefined {
  if (!tab) {
    return undefined;
  }
  return {
    ...tab,
    getContextInfo: (_onlySessionProperties, classicMode) => {
      const entityKeys = classicMode === false;
      return {
        ...buildAncestorsContext(ancestors, entityKeys),
        ...tabContext(tab, record, auxiliaryInputs, entityKeys),
      };
    },
  };
}

/** The Classic context of one tab: its record values by input name and its auxiliary inputs, without display data. */
function tabContext(
  tab: Tab,
  record: Record<string, unknown> | null | undefined,
  auxiliaryInputs: Record<string, unknown> | undefined,
  entityKeys = false
): Record<string, unknown> {
  const values = entityKeys ? byEntityProperty(tab, record) : buildProcessPayload(record ?? {}, tab);
  return withoutDisplayData({ ...values, ...auxiliaryInputs });
}

/** The record values keyed `@Entity.property@`, as Classic `getContextInfo` without classic mode. */
export function byEntityProperty(
  tab: Tab,
  record: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  const withoutDisplay = withoutDisplayData(record ?? {});
  return Object.fromEntries(
    Object.entries(withoutDisplay).map(([property, value]) => [`@${tab.entityName}.${property}@`, value])
  );
}

/**
 * The contexts of the tabs above the launching one merged from the root down, so a closer tab wins (Classic builds
 * each parent's context on top of its own parent's).
 *
 * @param ancestors - The tabs above the launching one, from the direct parent up to the root
 * @param entityKeys - Whether the values are keyed `@Entity.property@` (Classic `classicMode` false)
 */
export function buildAncestorsContext(
  ancestors: AncestorSnapshot[] | undefined,
  entityKeys = false
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const ancestor of [...(ancestors ?? [])].reverse()) {
    if (ancestor.values) {
      Object.assign(merged, tabContext(ancestor.tab, ancestor.values, ancestor.auxiliaryInputs, entityKeys));
    }
  }
  return merged;
}

/** Record keys that only carry display data: never part of a Classic context. */
const DISPLAY_KEYS = new Set(["_identifier", "_entityName", "$ref", "recordTime", "_computedColumns"]);

/** Whether a context key holds display data: an identifier or the list entries of a field (`type$_entries`). */
const isDisplayKey = (key: string) => DISPLAY_KEYS.has(key) || key.includes("$_");

/** The context without the display data of the record, as Classic `getContextInfo()` returns it. */
export function withoutDisplayData(context: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(context).filter(([key]) => !isDisplayKey(key)));
}

/**
 * The record selected in the root tab of a chain of tabs (from the launching tab up to the root), or null when the
 * root has none: Classic `parentWindow.views[0].getParentRecord()` of a process dialog.
 *
 * @param chain - The launching tab and the tabs above it, from the launching tab up to the root
 */
export function rootSelectedRecord(chain: AncestorSnapshot[] | undefined): EntityData | null {
  const root = chain?.[chain.length - 1];
  return (root?.values as EntityData | undefined) ?? null;
}
