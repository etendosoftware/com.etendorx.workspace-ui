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

import { toOpenableLinkUrl } from "@/utils/form/linkUrl";
import type { LoginConfig, LoginLogo } from "@/utils/session/loginConfig";

/** Next route that serves the login logos of System Info before the user logs in. */
export const LOGIN_LOGO_PATH = "/api/auth/login-logo";

/** Query parameter with the logo to serve. */
export const LOGIN_LOGO_PARAM = "logo";

/** Query parameter with the version of the logo, so a changed logo is not served from the browser cache. */
export const LOGO_VERSION_PARAM = "v";

/** The login logos of System Info, as the login logo route names them. */
export const LOGIN_LOGO_KEYS = {
  COMPANY: "company",
  IT_SERVICE: "itService",
} as const;

export type LoginLogoKey = (typeof LOGIN_LOGO_KEYS)[keyof typeof LOGIN_LOGO_KEYS];

/** What the login page shows: the URL of each configured logo and the address it links to. */
export interface LoginBranding {
  companyLogoUrl: string | null;
  companyLinkUrl: string | null;
  itServiceLogoUrl: string | null;
  itServiceLinkUrl: string | null;
}

/** The login page with nothing configured: the Etendo logo and no links. */
export const NO_LOGIN_BRANDING: LoginBranding = {
  companyLogoUrl: null,
  companyLinkUrl: null,
  itServiceLogoUrl: null,
  itServiceLinkUrl: null,
};

/**
 * URL of a login logo, with its version.
 *
 * @param key - Logo to serve
 * @param logo - The configured logo, or `null`
 * @returns The URL, or `null` when the logo is not configured
 */
export const getLoginLogoUrl = (key: LoginLogoKey, logo: LoginLogo | null): string | null => {
  if (!logo) return null;
  const query = new URLSearchParams({ [LOGIN_LOGO_PARAM]: key, [LOGO_VERSION_PARAM]: String(logo.version) });
  return `${LOGIN_LOGO_PATH}?${query}`;
};

/**
 * What the login page shows from its configuration. The links are opened as Classic does: an address without
 * protocol gets the default one, and an address that cannot be opened is dropped.
 *
 * @param config - Configuration of the login screen
 * @returns The logos and links to show
 */
export const toLoginBranding = (config: LoginConfig): LoginBranding => ({
  companyLogoUrl: getLoginLogoUrl(LOGIN_LOGO_KEYS.COMPANY, config.companyLoginLogo),
  companyLinkUrl: toOpenableLinkUrl(config.companyUrl),
  itServiceLogoUrl: getLoginLogoUrl(LOGIN_LOGO_KEYS.IT_SERVICE, config.itServiceLoginLogo),
  itServiceLinkUrl: toOpenableLinkUrl(config.supportUrl),
});
