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

import { useTranslation } from "@/hooks/useTranslation";
import { formatMessage } from "@/utils/formatMessage";
import { useState, useCallback } from "react";
import type { StatusType } from "@workspaceui/componentlibrary/src/components/StatusModal/types";

interface ConfirmationState {
  isOpen: boolean;
  statusType: StatusType;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmDisabled?: boolean;
  showCancel: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

interface ConfirmationOptions {
  type?: StatusType;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmDisabled?: boolean;
  showCancel?: boolean;
}

/**
 * Hook for managing confirmation modals in Table component using StatusModal
 * Replaces the old useConfirmationDialog hook with StatusModal-based confirmations
 */
export function useTableConfirmation() {
  const { t } = useTranslation();
  const [confirmationState, setConfirmationState] = useState<ConfirmationState>({
    isOpen: false,
    statusType: "info",
    title: "",
    message: "",
    showCancel: true,
    onConfirm: () => {},
    onCancel: () => {},
  });

  const showConfirmation = useCallback((options: ConfirmationOptions, onConfirm: () => void, onCancel?: () => void) => {
    setConfirmationState({
      isOpen: true,
      statusType: options.type || "info",
      title: options.title,
      message: options.message,
      confirmText: options.confirmText,
      cancelText: options.cancelText,
      confirmDisabled: options.confirmDisabled,
      showCancel: options.showCancel !== false,
      onConfirm: () => {
        setConfirmationState((prev) => ({ ...prev, isOpen: false }));
        onConfirm();
      },
      onCancel: () => {
        setConfirmationState((prev) => ({ ...prev, isOpen: false }));
        onCancel?.();
      },
    });
  }, []);

  const hideConfirmation = useCallback(() => {
    setConfirmationState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  // Specific confirmation dialog methods
  const confirmDiscardChanges = useCallback(
    (onConfirm: () => void, onCancel?: () => void, hasUnsavedChanges = true) => {
      if (!hasUnsavedChanges) {
        onConfirm();
        return;
      }

      showConfirmation(
        {
          type: "warning",
          title: t("table.confirmation.discardTitle"),
          message: t("table.confirmation.discardMessage"),
          confirmText: t("table.confirmation.discard"),
          cancelText: t("table.confirmation.keepEditing"),
        },
        onConfirm,
        onCancel
      );
    },
    [showConfirmation, t]
  );

  const confirmSaveWithErrors = useCallback(
    (errors: string[], onConfirm: () => void, onCancel?: () => void) => {
      const errorList = errors.join("\n• ");
      showConfirmation(
        {
          type: "warning",
          title: t("table.confirmation.validationTitle"),
          message: formatMessage(t("table.confirmation.validationMessage"), errorList),
          confirmText: t("table.confirmation.fixErrors"),
          showCancel: false,
        },
        onCancel || (() => {}), // Use onCancel as the "fix errors" action
        onCancel
      );
    },
    [showConfirmation, t]
  );

  const confirmRetryAfterError = useCallback(
    (errorMessage: string, onRetry: () => void, onCancel?: () => void) => {
      showConfirmation(
        {
          type: "error",
          title: t("table.confirmation.saveFailedTitle"),
          message: formatMessage(t("table.confirmation.saveFailedMessage"), errorMessage),
          confirmText: t("table.confirmation.retry"),
          cancelText: t("common.cancel"),
        },
        onRetry,
        onCancel
      );
    },
    [showConfirmation, t]
  );

  const showSuccessMessage = useCallback(
    (message: string, onOk?: () => void) => {
      showConfirmation(
        {
          type: "success",
          title: t("table.confirmation.successTitle"),
          message,
          confirmText: t("table.confirmation.ok"),
          showCancel: false,
        },
        onOk || (() => {}),
        onOk
      );
    },
    [showConfirmation, t]
  );

  const confirmNavigateWithUnsavedChanges = useCallback(
    (onConfirm: () => void, onCancel?: () => void) => {
      showConfirmation(
        {
          type: "warning",
          title: t("table.confirmation.unsavedTitle"),
          message: t("table.confirmation.unsavedMessage"),
          confirmText: t("table.confirmation.leavePage"),
          cancelText: t("table.confirmation.stay"),
        },
        onConfirm,
        onCancel
      );
    },
    [showConfirmation, t]
  );

  return {
    confirmationState,
    showConfirmation,
    hideConfirmation,
    confirmDiscardChanges,
    confirmSaveWithErrors,
    confirmRetryAfterError,
    showSuccessMessage,
    confirmNavigateWithUnsavedChanges,
  };
}

export default useTableConfirmation;
