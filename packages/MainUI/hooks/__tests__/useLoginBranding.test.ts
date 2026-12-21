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

import { renderHook, waitFor } from "@testing-library/react";
import { useLoginBranding } from "../useLoginBranding";
import { fetchLoginConfig, STANDARD_LOGIN_CONFIG } from "@/utils/session/loginConfig";
import { applyForcedLoginRedirect } from "@/utils/session/forcedLoginUrl";
import { NO_LOGIN_BRANDING } from "@/utils/branding/loginBranding";

jest.mock("@/utils/session/loginConfig", () => ({
  ...jest.requireActual("@/utils/session/loginConfig"),
  fetchLoginConfig: jest.fn(),
}));
jest.mock("@/utils/session/forcedLoginUrl", () => ({ applyForcedLoginRedirect: jest.fn() }));

const FORCED_URL = "https://ui.example.com/";

describe("useLoginBranding", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reads the configuration once, applies the forced address and answers the login logos", async () => {
    jest.mocked(fetchLoginConfig).mockResolvedValue({
      ...STANDARD_LOGIN_CONFIG,
      forcedLoginUrl: FORCED_URL,
      companyLoginLogo: { version: 1 },
    });

    const { result } = renderHook(() => useLoginBranding());

    expect(result.current).toEqual(NO_LOGIN_BRANDING);
    await waitFor(() => expect(result.current.companyLogoUrl).toBe("/api/auth/login-logo?logo=company&v=1"));
    expect(fetchLoginConfig).toHaveBeenCalledTimes(1);
    expect(applyForcedLoginRedirect).toHaveBeenCalledWith(FORCED_URL);
  });

  it("does not update the login page once it is gone", async () => {
    let resolve!: (config: typeof STANDARD_LOGIN_CONFIG) => void;
    jest.mocked(fetchLoginConfig).mockReturnValue(
      new Promise((res) => {
        resolve = res;
      })
    );
    const { result, unmount } = renderHook(() => useLoginBranding());

    unmount();
    resolve({ ...STANDARD_LOGIN_CONFIG, companyLoginLogo: { version: 1 } });

    await waitFor(() => expect(applyForcedLoginRedirect).toHaveBeenCalled());
    expect(result.current).toEqual(NO_LOGIN_BRANDING);
  });
});
