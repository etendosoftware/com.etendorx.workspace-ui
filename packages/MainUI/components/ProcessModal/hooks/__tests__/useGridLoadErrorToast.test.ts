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

import { renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { useGridLoadErrorToast } from "../useGridLoadErrorToast";

jest.mock("sonner", () => ({ toast: { error: jest.fn(), dismiss: jest.fn() } }));
const mockTranslate = (key: string) => key;
jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: mockTranslate }) }));

const TOAST_ID = "toast-1";
const FAILURE = new Error("boom");

interface HookProps {
  error?: Error;
  retry: () => void;
}

const renderToast = (initialProps: HookProps) =>
  renderHook(({ error, retry }: HookProps) => useGridLoadErrorToast(error, retry), { initialProps });

describe("useGridLoadErrorToast", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (toast.error as jest.Mock).mockReturnValue(TOAST_ID);
  });

  it("shows nothing while the grid loads without errors", () => {
    renderToast({ retry: jest.fn() });

    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows the failure once, and retries with the latest callback", () => {
    const firstRetry = jest.fn();
    const latestRetry = jest.fn();
    const { rerender } = renderToast({ error: FAILURE, retry: firstRetry });
    rerender({ error: FAILURE, retry: latestRetry });

    expect(toast.error).toHaveBeenCalledTimes(1);
    const [message, options] = (toast.error as jest.Mock).mock.calls[0];
    expect(message).toBe("boom");
    options.action.onClick();
    expect(firstRetry).not.toHaveBeenCalled();
    expect(latestRetry).toHaveBeenCalledTimes(1);
  });

  it("removes the toast when the grid loads again", () => {
    const { rerender } = renderToast({ error: FAILURE, retry: jest.fn() });
    expect(toast.dismiss).not.toHaveBeenCalled();

    rerender({ error: undefined, retry: jest.fn() });

    expect(toast.dismiss).toHaveBeenCalledWith(TOAST_ID);
  });

  it("removes the toast when the process is closed", () => {
    const { unmount } = renderToast({ error: FAILURE, retry: jest.fn() });

    unmount();

    expect(toast.dismiss).toHaveBeenCalledWith(TOAST_ID);
  });
});
