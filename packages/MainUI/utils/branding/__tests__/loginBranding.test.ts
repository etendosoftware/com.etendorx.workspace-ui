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

import { getLoginLogoUrl, LOGIN_LOGO_KEYS, NO_LOGIN_BRANDING, toLoginBranding } from "../loginBranding";
import { STANDARD_LOGIN_CONFIG } from "@/utils/session/loginConfig";
import { DEFAULT_PROTOCOL } from "@/utils/menu/externalMenuEntry";

const COMPANY_URL = "www.example.com";

describe("getLoginLogoUrl", () => {
  it("requests a configured logo with its version, so a changed logo is not served from cache", () => {
    expect(getLoginLogoUrl(LOGIN_LOGO_KEYS.COMPANY, { version: 1700000000000 })).toBe(
      "/api/auth/login-logo?logo=company&v=1700000000000"
    );
  });

  it("has no URL for a logo that is not configured", () => {
    expect(getLoginLogoUrl(LOGIN_LOGO_KEYS.IT_SERVICE, null)).toBeNull();
  });
});

describe("toLoginBranding", () => {
  it("shows the configured logos with the addresses they link to, as Classic", () => {
    const branding = toLoginBranding({
      ...STANDARD_LOGIN_CONFIG,
      companyLoginLogo: { version: 1 },
      itServiceLoginLogo: { version: 2 },
      companyUrl: COMPANY_URL,
      supportUrl: `https://${COMPANY_URL}/support`,
    });

    expect(branding).toEqual({
      companyLogoUrl: "/api/auth/login-logo?logo=company&v=1",
      companyLinkUrl: `${DEFAULT_PROTOCOL}${COMPANY_URL}`,
      itServiceLogoUrl: "/api/auth/login-logo?logo=itService&v=2",
      itServiceLinkUrl: `https://${COMPANY_URL}/support`,
    });
  });

  it("shows the Etendo logo without links when nothing is configured", () => {
    expect(toLoginBranding(STANDARD_LOGIN_CONFIG)).toEqual(NO_LOGIN_BRANDING);
  });

  it("drops a link that cannot be opened", () => {
    expect(
      toLoginBranding({ ...STANDARD_LOGIN_CONFIG, companyUrl: "javascript://alert(1)" }).companyLinkUrl
    ).toBeNull();
  });
});
