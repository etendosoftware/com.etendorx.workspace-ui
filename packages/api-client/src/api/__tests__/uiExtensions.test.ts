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

import { fetchUiExtensions, UI_EXTENSIONS_PATH } from "../uiExtensions";
import { Metadata } from "../metadata";

describe("fetchUiExtensions", () => {
  const respond = (response: { ok: boolean; status?: number; data?: unknown }) =>
    jest.spyOn(Metadata.client, "request").mockResolvedValue(response as never);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("reads the modules with a GET that handles its own errors", async () => {
    const modules = [{ javaPackage: "com.acme", version: "1.0.0", apiVersion: 1, files: [] }];
    const request = respond({ ok: true, data: { modules } });

    await expect(fetchUiExtensions()).resolves.toEqual(modules);
    expect(request).toHaveBeenCalledWith(UI_EXTENSIONS_PATH, { method: "GET", handlesOwnError: true });
  });

  it("answers no modules when the response has none", async () => {
    respond({ ok: true, data: {} });

    await expect(fetchUiExtensions()).resolves.toEqual([]);
  });

  it("fails when the request fails", async () => {
    respond({ ok: false, status: 500 });

    await expect(fetchUiExtensions()).rejects.toThrow("500");
  });
});
