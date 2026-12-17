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

"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useUserStore } from "@/stores/userStore";
import { useLanguage } from "@/contexts/language";
import { useTranslation } from "@/hooks/useTranslation";
import { resolveCatalogLabel } from "@/utils/catalogLabel";
import { describeUiExtensionFailures, getUiExtensionFailures } from "@/utils/processes/definition/uiExtensionFailures";
import { loadUiExtensions } from "@/utils/processes/definition/uiExtensions";

/** User levels of the roles told about broken module scripts (System and Client administrators). */
const ADMIN_USER_LEVELS = ["S", "C"];

/** AD_Message of the notification title. */
export const BROKEN_SCRIPTS_MESSAGE = "ETMETA_NewUIScriptsBroken";

/** How long the notification stays, so an administrator has time to read the failing files. */
const BROKEN_SCRIPTS_TOAST_DURATION_MS = 15000;

/** Whether a role of this user level is told about broken module scripts. */
export function isUiExtensionsAdmin(userLevel: string | undefined): boolean {
  return ADMIN_USER_LEVELS.some((level) => (userLevel ?? "").includes(level));
}

/**
 * Loads the module extension scripts in the background as soon as the session is usable, as Classic loads its
 * global JavaScript at login, so the first process dialog does not wait for them. Renders nothing; the request is
 * shared with every later consumer and made again after a logout or a page reload.
 *
 * When a script has a syntax error, administrators get a notification right away, naming the module and file,
 * instead of finding out later through a process that does not behave as expected.
 */
export default function UiExtensionsPreloader(): null {
  const token = useUserStore((s) => s.token);
  const passwordExpired = useUserStore((s) => s.passwordExpired);
  const userLevel = useUserStore((s) => s.currentRole?.userLevel);
  const { getLabel } = useLanguage();
  const { t } = useTranslation();
  // Read through a ref: the labels arriving later must not re-run the effect (and show the notification again).
  const labelsRef = useRef({ getLabel, t });
  labelsRef.current = { getLabel, t };

  useEffect(() => {
    if (!token || passwordExpired) {
      return;
    }
    let cancelled = false;
    loadUiExtensions().then(() => {
      const failures = getUiExtensionFailures();
      if (!cancelled && failures.length > 0 && isUiExtensionsAdmin(userLevel)) {
        const title = resolveCatalogLabel(BROKEN_SCRIPTS_MESSAGE, "process.moduleScriptsBroken", labelsRef.current);
        toast.error(title, {
          description: describeUiExtensionFailures(failures),
          duration: BROKEN_SCRIPTS_TOAST_DURATION_MS,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token, passwordExpired, userLevel]);

  return null;
}
