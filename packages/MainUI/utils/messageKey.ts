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

/** Prefix of the search key of the interface messages in `AD_MESSAGE` (module `com.etendoerp.metadata`). */
const MESSAGE_PREFIX = "ETMETA_";

/** Keys whose search key would pass the 60 characters of `AD_MESSAGE.VALUE`: they have a shorter name. */
const SHORT_NAMES: Record<string, string> = {
  "processModal.gridToolbar.openLegacyReport.popupBlockedTitle": "processModal_openLegacyReport_popupBlockedTitle",
  "processModal.gridToolbar.openLegacyReport.openManually": "processModal_openLegacyReport_openManually",
  "processModal.middlewareToken.errors.unreadableResponse": "processModal_middlewareToken_unreadable",
  "processModal.middlewareToken.errors.noRecordSelected": "processModal_middlewareToken_noRecordSelected",
  "processModal.middlewareToken.errors.providerNotFound": "processModal_middlewareToken_providerNotFound",
  "copilot.assistantSelector.errorNoAssistantsAvailable": "copilot_assistantSelector_errorNoAssistants",
};

const nameOf = (key: string): string => SHORT_NAMES[key] ?? key.replace(/\./g, "_");

/**
 * Search key of the `AD_MESSAGE` that holds the text of a translation key: `login.title` is `ETMETA_login_title`.
 * Like in Classic, the text a user sees is the one of that message in the language of the user (`AD_MESSAGE_TRL`),
 * and the base one when the language has no translation.
 */
export const toMessageKey = (key: string): string => MESSAGE_PREFIX + nameOf(key);
