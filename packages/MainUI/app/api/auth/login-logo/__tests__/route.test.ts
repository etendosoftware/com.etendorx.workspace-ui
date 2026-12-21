/**
 * @jest-environment node
 */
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

import type { NextRequest } from "next/server";

jest.mock("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({ status: init?.status ?? 200, body }),
  },
}));
jest.mock("@/utils/logger");

import { GET } from "../route";

const ERP = "https://erp.example/etendo";
const LOGO_TYPE = "image/png";
const COMPANY_LOGO = "logo=company";

/** Request of the login page for a logo, optionally with its version. */
const requestFor = (query: string) =>
  ({ nextUrl: new URL(`https://ui.example/api/auth/login-logo?${query}`) }) as unknown as NextRequest;

describe("GET /api/auth/login-logo", () => {
  const OLD_ENV = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...OLD_ENV, ETENDO_CLASSIC_URL: ERP };
    global.fetch = jest.fn(
      async () => new Response("png", { status: 200, headers: { "content-type": LOGO_TYPE } })
    ) as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env = OLD_ENV;
    global.fetch = originalFetch;
  });

  it.each([
    ["company", "yourcompanylogin"],
    ["itService", "youritservicelogin"],
  ])("serves the %s login logo from the Classic logo servlet, without a token", async (key, classicLogo) => {
    const response = (await GET(requestFor(`logo=${key}&v=1`))) as Response;

    expect(global.fetch).toHaveBeenCalledWith(`${ERP}/utility/ShowImageLogo?logo=${classicLogo}`);
    expect(await response.text()).toBe("png");
    expect(response.headers.get("Content-Type")).toBe(LOGO_TYPE);
    expect(response.headers.get("Content-Security-Policy")).toBe("script-src 'none'");
  });

  it("lets the browser keep a versioned logo, since a new logo comes with a new version", async () => {
    const response = (await GET(requestFor(`${COMPANY_LOGO}&v=1700000000000`))) as Response;

    expect(response.headers.get("Cache-Control")).toContain("immutable");
  });

  it("revalidates a logo requested without a version", async () => {
    const response = (await GET(requestFor(COMPANY_LOGO))) as Response;

    expect(response.headers.get("Cache-Control")).toBe("no-cache");
  });

  it.each(["logo=yourcompanymenu", "logo=yourcompanylogin", "logo=constructor", "logo=", ""])(
    "answers 404 for any other logo without reaching the ERP (%s)",
    async (query) => {
      const response = (await GET(requestFor(query))) as unknown as { status: number };

      expect(response.status).toBe(404);
      expect(global.fetch).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["the ERP refuses the request", async () => new Response("", { status: 500 })],
    ["the ERP cannot be reached", async () => Promise.reject(new Error("down"))],
  ])("answers 502 when %s", async (_case, implementation) => {
    global.fetch = jest.fn(implementation) as unknown as typeof fetch;

    const response = (await GET(requestFor(COMPANY_LOGO))) as unknown as { status: number };

    expect(response.status).toBe(502);
  });

  it("serves a logo without a type as binary", async () => {
    global.fetch = jest.fn(async () => new Response(new Uint8Array([1]), { status: 200 })) as unknown as typeof fetch;

    const response = (await GET(requestFor(COMPANY_LOGO))) as Response;

    expect(response.headers.get("Content-Type")).toBe("application/octet-stream");
  });
});
