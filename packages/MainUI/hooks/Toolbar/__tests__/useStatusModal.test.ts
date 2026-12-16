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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { useStatusModal } from "../useStatusModal";

const mockGetLabel = jest.fn((key: string) => key);
jest.mock("@/contexts/language", () => ({
  useLanguage: () => ({ getLabel: mockGetLabel }),
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  },
}));

const mockToastError = toast.error as jest.Mock;

describe("useStatusModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows the text of a bare message code in the language of the user", () => {
    mockGetLabel.mockImplementation((key) => (key === "OBUIAPP_ActionNotAllowed" ? "Action not allowed" : key));
    const { result } = renderHook(() => useStatusModal());

    result.current.showErrorModal("OBUIAPP_ActionNotAllowed");

    expect(mockToastError.mock.calls[0][0].props.message).toBe("Action not allowed");
  });

  it("leaves a sentence, and a code the catalog does not know, as it is", () => {
    const { result } = renderHook(() => useStatusModal());

    result.current.showErrorModal("Something went wrong");
    result.current.showErrorModal("UNKNOWN_Code");

    expect(mockToastError.mock.calls[0][0].props.message).toBe("Something went wrong");
    expect(mockToastError.mock.calls[1][0].props.message).toBe("UNKNOWN_Code");
  });

  it("makes the toast persistent and forwards onReload/reloadLabel when onReload is provided", () => {
    const onReload = jest.fn();
    const { result } = renderHook(() => useStatusModal());

    result.current.showErrorModal("Conflict detected", { onReload, reloadLabel: "Reload" });

    expect(mockToastError).toHaveBeenCalledTimes(1);
    const [titleNode, toastOptions] = mockToastError.mock.calls[0];

    expect(toastOptions.duration).toBe(Number.POSITIVE_INFINITY);
    expect(titleNode.props.onReload).toBe(onReload);
    expect(titleNode.props.reloadLabel).toBe("Reload");
  });

  it("keeps the default auto-dismiss duration and no reload action for a plain error", () => {
    const { result } = renderHook(() => useStatusModal());

    result.current.showErrorModal("Something went wrong");

    expect(mockToastError).toHaveBeenCalledTimes(1);
    const [titleNode, toastOptions] = mockToastError.mock.calls[0];

    expect(toastOptions.duration).toBe(4000);
    expect(titleNode.props.onReload).toBeUndefined();
  });
  it("uses the toast of its type for success, warning and any other status", () => {
    const { result } = renderHook(() => useStatusModal());

    result.current.showSuccessModal("Saved");
    result.current.showDeleteSuccessModal("Deleted");
    result.current.showWarningModal("Careful");
    result.current.showStatusModal("info", "FYI");

    expect(toast.success).toHaveBeenCalledTimes(2);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it("shows the error message of the toast in the language of the user and calls onAfterClose on dismiss", () => {
    mockGetLabel.mockImplementation((key) => (key === "OBUIAPP_Detail" ? "Detail text" : key));
    const onAfterClose = jest.fn();
    const { result } = renderHook(() => useStatusModal());

    result.current.showErrorModal("Failed", { errorMessage: "OBUIAPP_Detail", onAfterClose });

    const toastOptions = mockToastError.mock.calls[0][1];
    expect(toastOptions.description.props.message).toBe("Detail text");
    toastOptions.onDismiss();
    toastOptions.onAutoClose();
    expect(onAfterClose).toHaveBeenCalledTimes(2);
  });

  it("keeps the toast persistent for the result of a process", () => {
    const { result } = renderHook(() => useStatusModal());

    result.current.showSuccessModal("Done", { isProcessResult: true });

    expect((toast.success as jest.Mock).mock.calls[0][1].duration).toBe(Number.POSITIVE_INFINITY);
  });

  it("runs the confirmed action once and clears the confirmation", () => {
    const onConfirm = jest.fn();
    const { result } = renderHook(() => useStatusModal());

    act(() => result.current.showConfirmModal({ confirmText: "Sure?", onConfirm }));
    expect(result.current.confirmAction?.confirmText).toBe("Sure?");

    act(() => result.current.handleConfirm());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(result.current.confirmAction).toBeNull();

    act(() => result.current.handleConfirm());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("drops the confirmation without running the action when it is cancelled", () => {
    const onConfirm = jest.fn();
    const { result } = renderHook(() => useStatusModal());

    act(() => result.current.showConfirmModal({ confirmText: "Sure?", onConfirm }));
    act(() => result.current.handleCancelConfirm());

    expect(onConfirm).not.toHaveBeenCalled();
    expect(result.current.confirmAction).toBeNull();
    expect(() => result.current.hideStatusModal()).not.toThrow();
  });
});
