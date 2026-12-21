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

import { fetchLoginConfig, LOGIN_CONFIG_PATH, STANDARD_LOGIN_CONFIG, toLoginConfig } from "../loginConfig";

jest.mock("@/utils/logger");

const CONFIGURED = {
  forcedLoginUrl: "https://ui.example.com/",
  companyLoginLogo: { version: 1 },
  itServiceLoginLogo: { version: 2 },
  companyUrl: "www.example.com",
  supportUrl: "support.example.com",
};

describe("toLoginConfig", () => {
  it("keeps the configuration answered by the backend", () => {
    expect(toLoginConfig(CONFIGURED)).toEqual(CONFIGURED);
  });

  it("completes a configuration of an older backend with the standard login", () => {
    expect(toLoginConfig({ forcedLoginUrl: CONFIGURED.forcedLoginUrl })).toEqual({
      ...STANDARD_LOGIN_CONFIG,
      forcedLoginUrl: CONFIGURED.forcedLoginUrl,
    });
  });
});

describe("fetchLoginConfig", () => {
  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("reads the configuration of the login screen with one request", async () => {
    global.fetch = jest.fn(async () => ({ json: async () => CONFIGURED })) as unknown as typeof fetch;

    await expect(fetchLoginConfig()).resolves.toEqual(CONFIGURED);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(LOGIN_CONFIG_PATH);
  });

  it("answers the standard login when the configuration cannot be read", async () => {
    global.fetch = jest.fn(async () => Promise.reject(new Error("down"))) as unknown as typeof fetch;

    await expect(fetchLoginConfig()).resolves.toEqual(STANDARD_LOGIN_CONFIG);
  });
});
