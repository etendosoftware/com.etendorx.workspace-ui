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

import { useCallback, useEffect, useState } from "react";
import { useUserStore } from "@/stores/userStore";
import { useAuthenticatedImageState } from "@/hooks/useAuthenticatedImage";
import { logger } from "@/utils/logger";

/** The menu logo of the session client, as the sidebar shows it. */
export interface CompanyMenuLogo {
  /** Object URL of the loaded logo; `null` while it loads, when it is not configured or when it failed. */
  url: string | null;
  /** True while a configured logo loads, so the sidebar does not flash the Etendo logo before it. */
  loading: boolean;
  /** Marks the loaded logo as broken (the image could not be drawn): the sidebar shows the Etendo logo. */
  markBroken: () => void;
}

/**
 * Loads the menu logo of the session client (Client Info, then System Info), as Classic's top bar shows it. The
 * session answers its image and version, so a role of another client, or a changed logo, loads the new image. A
 * failure is reported in the console only.
 */
export function useCompanyMenuLogo(): CompanyMenuLogo {
  const companyLogo = useUserStore((s) => s.companyLogo);
  const { url, failed } = useAuthenticatedImageState(companyLogo?.id ?? null, companyLogo?.version);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (failed) {
      logger.warn(`Could not load the company menu logo ${companyLogo?.id}; showing the Etendo logo`);
    }
  }, [failed, companyLogo?.id]);

  const markBroken = useCallback(() => setBrokenUrl(url), [url]);

  return {
    url: url === brokenUrl ? null : url,
    loading: Boolean(companyLogo) && !url && !failed,
    markBroken,
  };
}
