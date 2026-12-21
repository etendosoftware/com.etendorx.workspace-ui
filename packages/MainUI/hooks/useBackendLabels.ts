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

import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import type { Labels } from "@workspaceui/api-client/src/api/types";
import { type Dispatch, type SetStateAction, useEffect, useState } from "react";
import { registerSessionReset } from "@/utils/session/resetSessionState";

// A new session reads the labels again, so the texts of messages added meanwhile are not missed. The request is
// revalidated with its ETag, so it costs a 304 while nothing changed.
registerSessionReset(() => Metadata.clearLabelsCache());

/** Next route with the texts of the login screen, readable before the user logs in. */
export const LOGIN_LABELS_PATH = "/api/auth/login-labels";

/**
 * Language of the login texts when the page has none yet (a first visit): the first language of the browser, written
 * as the backend knows it (`es-ES` is `es_ES`). The backend answers in its default language when it is not an
 * active one. Once the user logs in the language of the user's profile takes over.
 */
export const getBrowserLanguage = (): string => {
  if (typeof navigator === "undefined") return "";
  return (navigator.languages?.[0] ?? navigator.language ?? "").replace("-", "_");
};

/**
 * Loads the backend message dictionary (AD_MESSAGE labels) for the current
 * language so that label keys (e.g. the ones used by migrated process scripts
 * through `OB.I18N.getLabel`) can be resolved on the client.
 *
 * Fetching only runs once both a language and an auth token are available. The language is always
 * available on an authenticated session: `updateSessionInfo` derives it from the user's default
 * language or, when the user has none, from the language the backend resolved for the session
 * (`SessionResponse.currentLanguage`). Losing that fallback would silently leave this dictionary
 * empty and every backend message code unresolved.
 * `Metadata.getLabels` is cached per language (the language is aligned by the
 * provider via `Metadata.setLanguage`), so revisits do not trigger redundant
 * requests. On failure the dictionary is left untouched, degrading to the
 * raw-key fallback rather than breaking the render.
 *
 * Without a token (the login screen) only the texts of the login screen are loaded, from a public route, in the
 * language of the page or the default one. They are replaced by the whole dictionary once the user logs in, and
 * again by the login ones when the session ends.
 *
 * Returns the dictionary together with its setter so the language context can
 * keep exposing `setLabels`.
 */
export function useBackendLabels(
  language: string | null,
  token: string | null
): [Labels, Dispatch<SetStateAction<Labels>>] {
  const [labels, setLabels] = useState<Labels>({});

  useEffect(() => {
    let cancelled = false;

    if (!token) {
      fetch(`${LOGIN_LABELS_PATH}?language=${encodeURIComponent(language ?? getBrowserLanguage())}`)
        .then((response) => (response.ok ? response.json() : {}))
        .then((data: Labels) => {
          if (!cancelled) {
            setLabels(data);
          }
        })
        .catch((error) => {
          console.error("Failed to load the login labels", error);
        });

      return () => {
        cancelled = true;
      };
    }

    if (!language) {
      return;
    }

    Metadata.getLabels()
      .then((data) => {
        if (!cancelled) {
          setLabels(data);
        }
      })
      .catch((error) => {
        console.error("Failed to load labels", error);
      });

    return () => {
      cancelled = true;
    };
  }, [language, token]);

  return [labels, setLabels];
}
