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

import { act, renderHook } from "@testing-library/react";
import { useCompanyMenuLogo } from "../useCompanyMenuLogo";
import { useAuthenticatedImageState } from "@/hooks/useAuthenticatedImage";
import { useUserStore } from "@/stores/userStore";
import { logger } from "@/utils/logger";

jest.mock("@/hooks/useAuthenticatedImage", () => ({ useAuthenticatedImageState: jest.fn() }));
jest.mock("@/utils/logger");

const LOGO = { id: "img1", version: 1700000000000 };
const BLOB_URL = "blob:logo";

/** Stubs the loading of the stored image. */
const stubImage = (url: string | null, failed = false) =>
  jest.mocked(useAuthenticatedImageState).mockReturnValue({ url, failed });

describe("useCompanyMenuLogo", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    act(() => useUserStore.setState({ companyLogo: LOGO }));
  });

  it("loads the menu logo of the session by its image, with its version for the cache", () => {
    stubImage(BLOB_URL);

    const { result } = renderHook(() => useCompanyMenuLogo());

    expect(useAuthenticatedImageState).toHaveBeenCalledWith(LOGO.id, LOGO.version);
    expect(result.current).toMatchObject({ url: BLOB_URL, loading: false });
  });

  it("loads the logo of the new client when the role changes", () => {
    stubImage(BLOB_URL);
    renderHook(() => useCompanyMenuLogo());

    act(() => useUserStore.setState({ companyLogo: { id: "img2", version: 2 } }));

    expect(useAuthenticatedImageState).toHaveBeenLastCalledWith("img2", 2);
  });

  it("is loading while a configured logo has not arrived, so the Etendo logo does not flash", () => {
    stubImage(null);

    const { result } = renderHook(() => useCompanyMenuLogo());

    expect(result.current).toMatchObject({ url: null, loading: true });
  });

  it("has no logo when the session has none", () => {
    act(() => useUserStore.setState({ companyLogo: null }));
    stubImage(null);

    const { result } = renderHook(() => useCompanyMenuLogo());

    expect(useAuthenticatedImageState).toHaveBeenCalledWith(null, undefined);
    expect(result.current).toMatchObject({ url: null, loading: false });
  });

  it("logs a logo that cannot be read and shows the Etendo logo", () => {
    stubImage(null, true);

    const { result } = renderHook(() => useCompanyMenuLogo());

    expect(result.current).toMatchObject({ url: null, loading: false });
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("drops a logo that cannot be drawn", () => {
    stubImage(BLOB_URL);
    const { result } = renderHook(() => useCompanyMenuLogo());

    act(() => result.current.markBroken());

    expect(result.current.url).toBeNull();
  });
});
