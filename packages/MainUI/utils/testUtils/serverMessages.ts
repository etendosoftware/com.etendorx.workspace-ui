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

/** Ids and messages shared by the tests of the links of server messages. */
export const BUSINESS_PARTNER_TAB_ID = "220";
export const RECORD_A = "2B3AD9BBB24547C49F87D5EDD0AF7E15";
export const RECORD_B = "C68953B28CAA4F0E986A514BEC5E55E7";

/** The text of the core message `InitBPCurrencyLnk` for a business partner. */
export const currencyMessage = (recordId: string, name: string): string =>
  `Please initialize <a class="LabelLink" onclick="OB.Utilities.openDirectTab('${BUSINESS_PARTNER_TAB_ID}', '${recordId}')" href="#"> ${name} </a> business partner currency before processing the document.`;
