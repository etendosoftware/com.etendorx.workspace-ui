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

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import { getDatasourceErrorMessage } from "@/utils/table/datasourceError";

/**
 * Shows the failed load of a process grid in a toast that stays until it is closed, retried or no longer true. As in
 * Classic, the failure is announced over the process: the grid, the filters and the other parameters stay as they are.
 *
 * @param error Failure of the last load, undefined when it did not fail.
 * @param retry Loads the grid again.
 */
export function useGridLoadErrorToast(error: unknown, retry: () => void): void {
  const { t } = useTranslation();
  // Read when the user retries: a new `retry` must not show again a toast the user closed
  const retryRef = useRef(retry);
  retryRef.current = retry;

  useEffect(() => {
    if (!error) {
      return;
    }
    const toastId = toast.error(getDatasourceErrorMessage(error, t), {
      duration: Number.POSITIVE_INFINITY,
      action: { label: t("errors.internalServerError.retry"), onClick: () => retryRef.current() },
    });
    return () => {
      toast.dismiss(toastId);
    };
  }, [error, t]);
}
