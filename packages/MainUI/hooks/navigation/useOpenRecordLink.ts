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

import { useCallback } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language";
import { useEntryUnavailableNotice } from "@/hooks/useEntryUnavailableNotice";
import { useTranslation } from "@/hooks/useTranslation";
import { resolveCatalogLabel } from "@/utils/catalogLabel";
import type { RecordLinkTarget } from "@/utils/processes/definition/sanitizeHtml";
import { openRecordLink, RECORD_LINK_RESULT } from "@/utils/window/openRecordLink";

/** `AD_MESSAGE` shown when the record of a link of a server message cannot be opened. */
export const RECORD_CANNOT_BE_OPENED_MESSAGE = "ETMETA_RecordCannotBeOpened";

/**
 * Opens the record of a link of a server message, or tells the user why it cannot be opened.
 *
 * @returns Function that opens the target; `onBeforeOpen` runs only when the record opens
 */
export function useOpenRecordLink() {
  const { getLabel } = useLanguage();
  const { t } = useTranslation();
  const notifyNoAccess = useEntryUnavailableNotice();

  return useCallback(
    async (target: RecordLinkTarget, onBeforeOpen?: () => void) => {
      const result = await openRecordLink(target, onBeforeOpen);
      if (result === RECORD_LINK_RESULT.NO_ACCESS) {
        notifyNoAccess();
      } else if (result === RECORD_LINK_RESULT.NOT_FOUND) {
        toast.warning(
          resolveCatalogLabel(RECORD_CANNOT_BE_OPENED_MESSAGE, "common.recordCannotBeOpened", { getLabel, t })
        );
      }
    },
    [getLabel, t, notifyNoAccess]
  );
}
