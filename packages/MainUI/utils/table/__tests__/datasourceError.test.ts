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

import { DEFAULT_ACCESS_TABLE_NO_VIEW_ERROR } from "@/utils/session/constants";
import { getDatasourceErrorMessage } from "../datasourceError";

const SERVER_MESSAGE = "Wrong query";
const GENERIC_MESSAGE = "errors.internalServerError.description";
const serverFailure = (message: string) => ({ response: { error: { message } } });

describe("getDatasourceErrorMessage", () => {
  it.each([
    ["the message of the server", serverFailure(SERVER_MESSAGE), SERVER_MESSAGE],
    [
      "the message of the server inside a proxy error",
      { __error: true, body: serverFailure(SERVER_MESSAGE) },
      SERVER_MESSAGE,
    ],
    ["the permission text", serverFailure(DEFAULT_ACCESS_TABLE_NO_VIEW_ERROR), "errors.accessDenied.tableDescription"],
    [
      "the network text when the server is not reached",
      new TypeError("Failed to fetch"),
      "errors.networkError.description",
    ],
    ["the message of any other error", new Error("boom"), "boom"],
    ["the generic text for an error without message", new Error(), GENERIC_MESSAGE],
    ["the generic text for a body without message", { error: "Failed to fetch data" }, GENERIC_MESSAGE],
  ])("gives %s", (_case, error, expected) => {
    expect(getDatasourceErrorMessage(error, (key) => key)).toBe(expected);
  });
});
