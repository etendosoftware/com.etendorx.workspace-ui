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

import { useEffect, useState } from "react";
import { applyForcedLoginRedirect } from "@/utils/session/forcedLoginUrl";
import { fetchLoginConfig } from "@/utils/session/loginConfig";
import { NO_LOGIN_BRANDING, toLoginBranding, type LoginBranding } from "@/utils/branding/loginBranding";

/**
 * Reads the configuration of the login screen once: moves the page to Classic's `ForcedLoginURL` when it applies,
 * and answers the login logos of System Info. Until it is read, and when it cannot be, the login shows the Etendo
 * logo.
 *
 * @returns The logos and links of the login page
 */
export function useLoginBranding(): LoginBranding {
  const [branding, setBranding] = useState<LoginBranding>(NO_LOGIN_BRANDING);

  useEffect(() => {
    let mounted = true;
    fetchLoginConfig().then((config) => {
      applyForcedLoginRedirect(config.forcedLoginUrl);
      if (mounted) {
        setBranding(toLoginBranding(config));
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return branding;
}
