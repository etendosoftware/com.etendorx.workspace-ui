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

import type { TranslateFunction } from "@/hooks/types";
import { extractDatasourceErrorMessage, isAccessDeniedError } from "@/utils/accessDenied";

/**
 * Text that explains to the user why a grid could not load its data: the message of the server when there is one,
 * otherwise what is known about the failure.
 */
export function getDatasourceErrorMessage(error: unknown, t: TranslateFunction): string {
  if (isAccessDeniedError(error)) {
    return t("errors.accessDenied.tableDescription");
  }
  const serverMessage = extractDatasourceErrorMessage(error);
  if (serverMessage) {
    return serverMessage;
  }
  // `fetch` rejects with a TypeError when the server cannot be reached
  if (error instanceof TypeError) {
    return t("errors.networkError.description");
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return t("errors.internalServerError.description");
}
