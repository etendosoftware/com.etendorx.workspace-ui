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

import type { TranslateFunction } from "./types";
import { useCallback } from "react";
import translations from "@workspaceui/componentlibrary/src/locales";
import { useLanguage } from "../contexts/language";
import { toMessageKey } from "../utils/messageKey";

export const useTranslation = () => {
  const { getLabel } = useLanguage();

  const t = useCallback<TranslateFunction>(
    (key) => {
      // Like in Classic, the text is the backend message (AD_MESSAGE) in the language of the user, which is the base
      // one when the language has no translation (AD_MESSAGE_TRL). The catalog of the code only has the base text and
      // stands in while the backend texts are not loaded. Without a language provider (isolated renders) there is no
      // backend dictionary
      if (getLabel) {
        const messageKey = toMessageKey(key);
        const backendText = getLabel(messageKey);
        if (backendText !== messageKey) {
          return backendText;
        }
      }

      const keys = key.split(".");
      let value: unknown = translations.en_US;

      for (const k of keys) {
        if (typeof value !== "object" || value === null || !(k in value)) {
          return key;
        }
        value = value[k as keyof typeof value];
      }

      if (typeof value !== "string") {
        return key;
      }

      return value;
    },
    [getLabel]
  );

  return { t };
};
