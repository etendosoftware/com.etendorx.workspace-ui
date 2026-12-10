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
import type { LiveTabValues } from "@/stores/liveTabValuesStore";
import { mergeDefinedValues } from "@/utils/expressions/mergeLiveValues";

// The snapshots of the tabs above a tab, apart from the display logic evaluation (ancestorContext): hooks and the
// process dialog read them without loading the expression compiler of the selectors.

/** What one ancestor tab contributes to the display logic of the tabs below it. */
export interface AncestorSnapshot {
  tab: Tab;
  /** Selected record of the tab, with the unsaved values its form is showing on top. */
  values?: Record<string, unknown>;
  /** Auxiliary inputs and session attributes the server computed for that same record. */
  auxiliaryInputs?: Record<string, unknown>;
}

/** Values of the entry when it belongs to the given record; values of any other record never leak. */
const valuesForRecord = (
  entry: LiveTabValues | undefined,
  record: EntityData | undefined
): Record<string, unknown> | undefined => {
  if (!record || entry?.recordId !== String(record.id)) {
    return undefined;
  }
  return entry.values;
};

/**
 * Selected record of a tab with the live values its form publishes on top, when they were
 * published for that same record.
 */
export const overlayLiveValues = (
  record: EntityData | undefined,
  liveEntry: LiveTabValues | undefined
): Record<string, unknown> | undefined => {
  const liveValues = valuesForRecord(liveEntry, record);
  if (!liveValues) {
    return record;
  }
  return mergeDefinedValues(record, liveValues);
};

/** Snapshot of an ancestor tab from its selected record and the entries published for it. */
export const toAncestorSnapshot = (
  tab: Tab,
  record: EntityData | undefined,
  liveEntry: LiveTabValues | undefined,
  selectionEntry: LiveTabValues | undefined
): AncestorSnapshot => ({
  tab,
  values: overlayLiveValues(record, liveEntry),
  auxiliaryInputs: valuesForRecord(selectionEntry, record),
});
