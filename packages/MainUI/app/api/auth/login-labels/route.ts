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

/** Metadata endpoint, reachable before the login, with the texts of the login screen. */
const LOGIN_LABELS_PATH = "/sws/com.etendoerp.metadata.meta/login-labels";

/**
 * GET /api/auth/login-labels?language=es_ES: the texts of the login screen in the language, before the user
 * logs in (`meta/labels` needs a session). Any failure answers no texts, so the login page shows the ones of
 * the code.
 */
export async function GET(request: NextRequest) {
  try {
    const language = request.nextUrl.searchParams.get("language") ?? "";
    const response = await fetch(joinUrl(process.env.ETENDO_CLASSIC_URL, LOGIN_LABELS_PATH), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language }),
    });
    if (!response.ok) {
      return NextResponse.json({});
    }
    return NextResponse.json(await response.json());
  } catch (error) {
    logger.warn("Could not read the login texts:", error);
    return NextResponse.json({});
  }
}
