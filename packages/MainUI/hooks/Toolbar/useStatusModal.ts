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

import type { StatusType } from "@workspaceui/componentlibrary/src/components/StatusModal/types";
import React, { useState, useCallback } from "react";
import { toast } from "sonner";
import { ToastContent } from "@/components/ToastContent";
import { hasRecordLink } from "@/utils/processes/definition/sanitizeHtml";
import { useLanguage } from "@/contexts/language";

/** An `AD_MESSAGE` search key on its own, such as `OBUIAPP_ActionNotAllowed`: the server sends it when it has no text. */
const MESSAGE_CODE = /^[A-Za-z][A-Za-z0-9]*_\w+$/;

interface ConfirmOptions {
  confirmText: string;
  onConfirm: () => void;
  saveLabel?: string;
  secondaryButtonLabel?: string;
}

export const useStatusModal = () => {
  // We keep state for ConfirmModal as it requires user interaction
  const { getLabel } = useLanguage();
  const [confirmAction, setConfirmAction] = useState<ConfirmOptions | null>(null);

  // Dummy state to avoid breaking consumers that read statusModal.open
  const statusModal = { open: false, statusType: "info" as StatusType, statusText: "", isDeleteSuccess: false };

  const showStatusModal = useCallback(
    (
      statusType: StatusType,
      statusText: string,
      options?: {
        errorMessage?: string;
        saveLabel?: string;
        secondaryButtonLabel?: string;
        onAfterClose?: () => void;
        isDeleteSuccess?: boolean;
        isProcessResult?: boolean; // Used to make toast persistent
        onReload?: () => void | Promise<void>;
        reloadLabel?: string;
      }
    ) => {
      // A bare message code is shown with its text in the language of the user, as Classic does
      const readable = (text?: string) => {
        if (!text || !MESSAGE_CODE.test(text)) return text;
        const label = getLabel?.(text);
        return label && label !== text ? label : text;
      };
      // A message with a link to a record waits for the user, who may have to read it and click the link
      const hasLink = hasRecordLink(statusText) || hasRecordLink(options?.errorMessage);
      const isPersistent = options?.isProcessResult || !!options?.onReload || hasLink;
      const description = options?.errorMessage
        ? React.createElement(ToastContent, { message: readable(options.errorMessage) as string })
        : undefined;
      const duration = isPersistent ? Number.POSITIVE_INFINITY : 4000;

      const toastOptions = {
        description,
        duration,
        onDismiss: () => {
          if (options?.onAfterClose) options.onAfterClose();
        },
        onAutoClose: () => {
          if (options?.onAfterClose) options.onAfterClose();
        },
      };

      const titleNode = React.createElement(ToastContent, {
        message: readable(statusText) as string,
        onReload: options?.onReload,
        reloadLabel: options?.reloadLabel,
      });

      if (statusType === "success") {
        toast.success(titleNode, toastOptions);
      } else if (statusType === "error") {
        toast.error(titleNode, toastOptions);
      } else if (statusType === "warning") {
        toast.warning(titleNode, toastOptions);
      } else {
        toast.info(titleNode, toastOptions);
      }
    },
    [getLabel]
  );

  const showSuccessModal = useCallback(
    (
      statusText: string,
      options?: {
        saveLabel?: string;
        secondaryButtonLabel?: string;
        onAfterClose?: () => void;
        isDeleteSuccess?: boolean;
        isProcessResult?: boolean;
      }
    ) => {
      showStatusModal("success", statusText, options);
    },
    [showStatusModal]
  );

  const showDeleteSuccessModal = useCallback(
    (
      statusText: string,
      options?: {
        saveLabel?: string;
        onAfterClose?: () => void;
      }
    ) => {
      showStatusModal("success", statusText, {
        ...options,
        isDeleteSuccess: true,
      });
    },
    [showStatusModal]
  );

  const showErrorModal = useCallback(
    (
      statusText: string,
      options?: {
        errorMessage?: string;
        saveLabel?: string;
        secondaryButtonLabel?: string;
        onAfterClose?: () => void;
        isProcessResult?: boolean;
        onReload?: () => void | Promise<void>;
        reloadLabel?: string;
      }
    ) => {
      showStatusModal("error", statusText, options);
    },
    [showStatusModal]
  );

  const showWarningModal = useCallback(
    (
      statusText: string,
      options?: {
        errorMessage?: string;
        saveLabel?: string;
        secondaryButtonLabel?: string;
        onAfterClose?: () => void;
        isProcessResult?: boolean;
      }
    ) => {
      showStatusModal("warning", statusText, options);
    },
    [showStatusModal]
  );

  const showConfirmModal = useCallback((options: ConfirmOptions) => {
    setConfirmAction(options);
  }, []);

  const handleConfirm = useCallback(() => {
    if (confirmAction) {
      const { onConfirm } = confirmAction;
      setConfirmAction(null);
      onConfirm();
    }
  }, [confirmAction]);

  const handleCancelConfirm = useCallback(() => {
    setConfirmAction(null);
  }, []);

  const hideStatusModal = useCallback(() => {
    // No-op for toasts
  }, []);

  return {
    statusModal,
    confirmAction,
    showStatusModal,
    showSuccessModal,
    showDeleteSuccessModal,
    showErrorModal,
    showWarningModal,
    showConfirmModal,
    handleConfirm,
    handleCancelConfirm,
    hideStatusModal,
  };
};
