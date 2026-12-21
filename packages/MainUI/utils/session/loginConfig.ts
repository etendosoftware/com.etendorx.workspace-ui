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

import { logger } from "@/utils/logger";

/** Next route with the System configuration of the login screen. */
export const LOGIN_CONFIG_PATH = "/api/auth/login-config";

/** A login logo configured in System Info: the update date of its image, in milliseconds. */
export interface LoginLogo {
  version: number;
}

/**
 * System configuration the login screen applies before the user logs in, as Classic `Login.java` reads it. A
 * logo is `null` when it is not configured: the login then shows the Etendo logo.
 */
export interface LoginConfig {
  /** Classic `ForcedLoginURL`; empty when not set. */
  forcedLoginUrl: string;
  /** System Info "Your Company Login Image". */
  companyLoginLogo: LoginLogo | null;
  /** System Info "Your IT Service Login Image". */
  itServiceLoginLogo: LoginLogo | null;
  /** System Info "Your Company URL", the address the company logo links to; empty when not set. */
  companyUrl: string;
  /** System Info "Support Contact", the address the IT service logo links to; empty when not set. */
  supportUrl: string;
}

/** Configuration when it cannot be read: the standard login, as Classic with nothing configured. */
export const STANDARD_LOGIN_CONFIG: LoginConfig = {
  forcedLoginUrl: "",
  companyLoginLogo: null,
  itServiceLoginLogo: null,
  companyUrl: "",
  supportUrl: "",
};

/**
 * Completes a configuration answered by the backend: a missing value (e.g. an older backend) is the standard one.
 *
 * @param data - Configuration answered by the backend
 * @returns The complete configuration
 */
export const toLoginConfig = (data: Partial<LoginConfig>): LoginConfig => ({
  forcedLoginUrl: data.forcedLoginUrl ?? STANDARD_LOGIN_CONFIG.forcedLoginUrl,
  companyLoginLogo: data.companyLoginLogo ?? STANDARD_LOGIN_CONFIG.companyLoginLogo,
  itServiceLoginLogo: data.itServiceLoginLogo ?? STANDARD_LOGIN_CONFIG.itServiceLoginLogo,
  companyUrl: data.companyUrl ?? STANDARD_LOGIN_CONFIG.companyUrl,
  supportUrl: data.supportUrl ?? STANDARD_LOGIN_CONFIG.supportUrl,
});

/**
 * Reads the configuration of the login screen. Any failure answers the standard login, so the login page always
 * shows.
 */
export async function fetchLoginConfig(): Promise<LoginConfig> {
  try {
    const response = await fetch(LOGIN_CONFIG_PATH);
    return toLoginConfig((await response.json()) as Partial<LoginConfig>);
  } catch (error) {
    logger.warn("Could not read the login configuration:", error);
    return STANDARD_LOGIN_CONFIG;
  }
}
