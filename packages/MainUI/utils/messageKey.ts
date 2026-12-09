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

/** Language whose texts are the base messages (`ETMETA_<key>`); every other language has its own messages. */
const BASE_LANGUAGE_CODE = "EN";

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

/** Search key of the `AD_MESSAGE` that holds the English text of a translation key: `login.title` is `ETMETA_login_title`. */
export const toMessageKey = (key: string): string => MESSAGE_PREFIX + nameOf(key);

/**
 * Search key of the message with the text of a translation key in a language other than English: the language code
 * goes after the prefix, so `login.title` in `es_ES` is `ETMETA_ES_login_title`. English, or no language, has no
 * message of its own: its text is the base one. A new language needs only its own messages, not a change here.
 */
export const toLocalizedMessageKey = (key: string, language?: string): string | undefined => {
  const code = language?.split("_")[0]?.toUpperCase();
  if (!code || code === BASE_LANGUAGE_CODE) return undefined;
  return `${MESSAGE_PREFIX}${code}_${nameOf(key)}`;
};

/**
 * Search key of the message with the text of a widget (its title or its description) in a language other than
 * English. The widgets are data of the module, with their English text: the key is made of the kind and of that text
 * in camel case, so `My Favorites` in `es_ES` is `ETMETA_ES_widget_title_myFavorites`. English has no message of its
 * own and a text without message is shown as it is.
 */
export const toWidgetMessageKey = (
  kind: "title" | "description",
  text: string,
  language?: string
): string | undefined => {
  const code = language?.split("_")[0]?.toUpperCase();
  if (!code || code === BASE_LANGUAGE_CODE) return undefined;
  const words = text.match(/[A-Za-z0-9]+/g) ?? [];
  const name = words
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join("");
  return `${MESSAGE_PREFIX}${code}_widget_${kind}_${name}`;
};
