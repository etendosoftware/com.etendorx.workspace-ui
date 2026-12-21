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

import { type NextRequest, NextResponse } from "next/server";
import { logger } from "@/utils/logger";
import { joinUrl } from "../../_utils/url";
import {
  LOGIN_LOGO_KEYS,
  LOGIN_LOGO_PARAM,
  LOGO_VERSION_PARAM,
  type LoginLogoKey,
} from "@/utils/branding/loginBranding";

/** Classic servlet that serves the logos of System Info; like Classic's login page, it needs no session. */
const SHOW_IMAGE_LOGO_PATH = "/utility/ShowImageLogo";

/**
 * The only logos served without a session, with their Classic name: the two login logos of System Info, as the
 * Classic login page shows them. A client logo is never exposed before the session exists.
 */
const CLASSIC_LOGIN_LOGOS = new Map<string, string>([
  [LOGIN_LOGO_KEYS.COMPANY, "yourcompanylogin"],
  [LOGIN_LOGO_KEYS.IT_SERVICE, "youritservicelogin"],
] satisfies [LoginLogoKey, string][]);

/** A versioned URL never changes its image: a new logo comes with a new version. */
const VERSIONED_CACHE_CONTROL = "public, max-age=31536000, immutable";
const UNVERSIONED_CACHE_CONTROL = "no-cache";
const DEFAULT_IMAGE_TYPE = "application/octet-stream";
/** As Classic serves stored images: an image opened on its own must never run a script (e.g. an SVG). */
const IMAGE_CONTENT_SECURITY_POLICY = "script-src 'none'";

const LOGO_READ_ERROR = "Could not read the login logo";

const errorResponse = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * GET /api/auth/login-logo?logo=company|itService&v=<version>: a login logo of System Info, before the user logs
 * in (the generic ERP proxy needs a session). Any other logo answers 404 without reaching the ERP.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const classicLogo = CLASSIC_LOGIN_LOGOS.get(params.get(LOGIN_LOGO_PARAM) ?? "");
  if (!classicLogo) {
    return errorResponse("Unknown login logo", 404);
  }

  try {
    const query = new URLSearchParams({ logo: classicLogo });
    const response = await fetch(`${joinUrl(process.env.ETENDO_CLASSIC_URL, SHOW_IMAGE_LOGO_PATH)}?${query}`);
    if (!response.ok) {
      logger.warn(`${LOGO_READ_ERROR} ${classicLogo}: ${response.status}`);
      return errorResponse(LOGO_READ_ERROR, 502);
    }
    const cacheControl = params.has(LOGO_VERSION_PARAM) ? VERSIONED_CACHE_CONTROL : UNVERSIONED_CACHE_CONTROL;
    return new Response(response.body, {
      headers: {
        "Content-Type": response.headers.get("content-type") ?? DEFAULT_IMAGE_TYPE,
        "Cache-Control": cacheControl,
        "Content-Security-Policy": IMAGE_CONTENT_SECURITY_POLICY,
      },
    });
  } catch (error) {
    logger.warn(`${LOGO_READ_ERROR} ${classicLogo}:`, error);
    return errorResponse(LOGO_READ_ERROR, 502);
  }
}
