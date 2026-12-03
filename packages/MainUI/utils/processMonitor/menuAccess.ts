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

import type { Menu } from "@workspaceui/api-client/src/api/types";
import { PROCESS_MONITOR_WINDOW_ID, PROCESS_REQUEST_WINDOW_ID } from "./constants";

const MONITOR_WINDOWS = new Set([PROCESS_MONITOR_WINDOW_ID, PROCESS_REQUEST_WINDOW_ID]);

/** Whether the menu of a role has an entry that opens one of the windows the background process monitor needs. */
export function menuHasMonitorWindow(menu: Menu[] | undefined): boolean {
  return (menu ?? []).some(
    (entry) =>
      (entry.windowId !== undefined && MONITOR_WINDOWS.has(entry.windowId)) || menuHasMonitorWindow(entry.children)
  );
}
