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

/**
 * The members of the Classic `isc` namespace the New UI offers to process scripts (`dialogs.ts`): the dialogs, the
 * message bar types, the utility functions (`iscUtilities.ts`) and the processing prompt (`promptStore.ts`). Any other
 * `isc` member is SmartClient, which the New UI does not run. Kept free of imports so the migration tooling can load it.
 */
export const SUPPORTED_ISC_MEMBERS = [
  "confirm",
  "ask",
  "warn",
  "say",
  "OBMessageBar",
  "isA",
  "addProperties",
  "clone",
  "shallowClone",
  "showPrompt",
  "clearPrompt",
  "OBRestDataSource",
  "OBTextItem",
] as const;

export type SupportedIscMember = (typeof SUPPORTED_ISC_MEMBERS)[number];
