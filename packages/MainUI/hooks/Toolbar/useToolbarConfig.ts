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

import { useToolbarContext } from "@/contexts/ToolbarContext";
import { useUserStore } from "@/stores/userStore";
import { useTabContext } from "@/contexts/tab";
import { logger } from "@/utils/logger";
import type { Tab, EntityData } from "@workspaceui/api-client/src/api/types";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearch } from "../../contexts/searchContext";
import { useDeleteRecord } from "../useDeleteRecord";
import { useMetadataContext } from "../useMetadataContext";
import { useTranslation } from "../useTranslation";
import { useStatusModal } from "./useStatusModal";
import { useSelected } from "@/hooks/useSelected";
import { useSelectedRecords } from "@/hooks/useSelectedRecords";
import { useSelectedRecord } from "@/hooks/useSelectedRecord";
import { useRecordContext } from "@/hooks/useRecordContext";
import type { ToolbarButtonMetadata } from "./types";
import { TOOLBAR_BUTTONS_ACTIONS } from "@/utils/toolbar/constants";
import { useWindowStore } from "@/stores/windowStore";
import { useCurrentWindowId, useCurrentWindowIdentifier } from "@/contexts/CurrentWindowContext";
import { useDatasourceContext } from "@/contexts/datasourceContext";
import { isRefreshAfterDeletionEnabled } from "@/utils/preferences/refreshAfterDeletion";
import type { ActionButton, ActionModalProps } from "@workspaceui/componentlibrary/src/components/ActionModal/types";
import { isEmptyArray } from "@/utils/commons";
import { getNewTabFormState } from "@/utils/window/utils";
import { copyRecordRequest, handleCopyRecordResponse } from "@/utils/processes/toolbar/utils";
import { FORM_MODES, TAB_MODES } from "@/utils/url/constants";
import { useTabRefreshContext } from "@/contexts/TabRefreshContext";
import { toast } from "sonner";
import { ToastContent } from "@/components/ToastContent";
import { sessionAwareFetch } from "@/utils/session/sessionAwareFetch";

export const useToolbarConfig = ({
  tabId,
  isFormView,
}: {
  tabId: string;
  isFormView: boolean;
  windowId?: string;
  parentId?: string | null;
}) => {
  const { setSearchQuery } = useSearch();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const { removeRecord } = useMetadataContext();
  const {
    statusModal,
    confirmAction,
    showDeleteSuccessModal,
    showErrorModal,
    showConfirmModal,
    handleConfirm,
    handleCancelConfirm,
    hideStatusModal,
  } = useStatusModal();
  const { t } = useTranslation();
  const {
    onRefresh,
    onSave,
    onNew,
    onBack,
    onFilter,
    onColumnFilters,
    onToggleTreeView,
    onShowTableAndForm,
    attachmentAction,
    onExportCSV,
    onPrintRecord,
    onAdvancedFilters,
  } = useToolbarContext();

  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [actionModal, setActionModal] = useState<Omit<ActionModalProps, "onClose"> & { isOpen: boolean }>({
    isOpen: false,
    title: "",
    message: "",
    buttons: [],
    t,
  });

  const token = useUserStore((s) => s.token);

  const closeActionModal = useCallback(() => {
    setActionModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const { tab } = useTabContext();

  const windowIdentifier = useCurrentWindowIdentifier();
  // AD window id (not the window *instance* key that windowIdentifier holds): this is what scopes
  // a preference lookup, so it is what the refresh-after-deletion gate needs.
  const currentWindowId = useCurrentWindowId();
  // The grid refetch must come from the datasource registry, which is keyed by tabId. The toolbar's
  // own onRefresh resolves by action owner (FORM outranks GRID), so deleting from a form would run
  // the form's reset instead of refetching the grid.
  const { refetchDatasource } = useDatasourceContext();

  // Zustand store — stable action references
  const clearSelectedRecord = useWindowStore((s) => s.clearSelectedRecord);
  const setSelectedRecord = useWindowStore((s) => s.setSelectedRecord);
  const setTabFormState = useWindowStore((s) => s.setTabFormState);

  const { graph } = useSelected();

  const selectedMultiple = useSelectedRecords(tab);
  const selectedRecord = useSelectedRecord(tab);
  const recordContext = useRecordContext();
  const { triggerParentRefreshes } = useTabRefreshContext();

  const selectedRecordId = useWindowStore((s) => {
    if (!windowIdentifier || !tab) return null;
    return s.windows[windowIdentifier]?.tabs[tab.id]?.selectedRecord ?? null;
  });

  const selectedIds = useMemo(() => {
    if (selectedMultiple.length > 0) {
      return selectedMultiple.map((r) => String(r.id));
    }

    if (selectedRecordId) {
      return [selectedRecordId];
    }

    return [];
  }, [selectedMultiple, selectedRecordId]);

  const { deleteRecord, loading: deleteLoading } = useDeleteRecord({
    tab: tab as Tab,
    onSuccess: (deletedCount) => {
      if (!tabId) return;

      let recordName = "";
      if (selectedMultiple.length > 1) {
        recordName = `${selectedMultiple.length} ${t("common.records")}`;
      } else if (selectedMultiple.length === 1) {
        const record = selectedMultiple[0];
        recordName = String(record._identifier || record.id || `${t("common.record")}`);
      } else if (selectedRecord) {
        recordName = String(selectedRecord._identifier || selectedRecord.id || `${t("common.records")}`);
      } else {
        recordName = `${deletedCount} ${t("common.records")}`;
      }

      const entityType = tab?.title || "";

      // Classic clears the selection as soon as the records are deleted, not when the message goes away: until
      // then the breadcrumb, the selection counter and the child tabs would still show the deleted records, and a
      // form would ask the server for one of them (ETC-60)
      if (windowIdentifier && tab) {
        clearSelectedRecord(windowIdentifier, tab.id);
        graph.clearSelected(tab);
        graph.clearSelectedMultiple(tab);
      }

      for (const recordId of selectedIds) {
        removeRecord(tabId, recordId);
      }

      const successMessage = `${entityType} '${recordName}' ${t("status.deleteSuccess")}`;

      showDeleteSuccessModal(successMessage, {
        saveLabel: t("common.close"),
        onAfterClose: () => {
          setIsDeleting(false);

          // Classic refreshes the grid after a successful delete only when the
          // OBUIAPP_RefreshAfterDeletion preference is enabled for this window; otherwise the
          // client-side row removal above is the whole behaviour. Runs after the selection is
          // cleared so the reload is evaluated against the post-delete result set — which is what
          // lets the single-record rule select the survivor when one record is left.
          if (tab && isRefreshAfterDeletionEnabled(currentWindowId)) {
            refetchDatasource(tab.id);
          }
        },
      });
    },
    onError: ({ errorMessage, needToRefresh = false }) => {
      logger.warn("Error deleting record(s):", errorMessage);

      showErrorModal(t("status.deleteError"), {
        errorMessage: errorMessage,
        saveLabel: t("common.close"),
        secondaryButtonLabel: t("modal.secondaryButtonLabel"),
        onAfterClose: () => {
          setIsDeleting(false);
        },
      });
      if (needToRefresh) {
        onRefresh?.();
      }
    },
    isFormView,
  });

  const getRecordsToDelete = useCallback((): EntityData[] | EntityData | [] => {
    if (selectedMultiple.length > 0) {
      return selectedMultiple;
    }

    return selectedIds.map((id) => ({ id }) as EntityData);
  }, [selectedIds, selectedMultiple]);

  const handleDeleteRecord = useCallback(async () => {
    if (tab) {
      if (selectedIds.length > 0) {
        const recordsToDelete: EntityData[] | EntityData = getRecordsToDelete();

        let confirmText: string;
        if (selectedIds.length === 1) {
          const recordToDelete = Array.isArray(recordsToDelete) ? recordsToDelete[0] : recordsToDelete;
          const identifier = String(recordToDelete._identifier || recordToDelete.id);
          confirmText = `${t("status.deleteConfirmation")} ${identifier}?`;
        } else {
          confirmText = `${t("status.multipleDeleteConfirmation")} ${selectedIds.length} ${t("common.records")}?`;
        }

        showConfirmModal({
          confirmText,
          onConfirm: async () => {
            setIsDeleting(true);
            await deleteRecord(
              selectedIds.length === 1 && Array.isArray(recordsToDelete) ? recordsToDelete[0] : recordsToDelete
            );
          },
          saveLabel: t("common.confirm"),
          secondaryButtonLabel: t("common.cancel"),
        });
      } else {
        showErrorModal(t("status.selectRecordError"), {
          saveLabel: t("common.close"),
          secondaryButtonLabel: t("modal.secondaryButtonLabel"),
        });
      }
    }
  }, [tab, selectedIds, getRecordsToDelete, showConfirmModal, t, deleteRecord, showErrorModal]);

  const onShareLink = useCallback(async () => {
    try {
      const currentUrl = window.location.href;
      await navigator.clipboard.writeText(currentUrl);
      logger.info("Sharable link copied to clipboard");
    } catch (error) {
      logger.error("Error copying URL to clipboard:", error);
    }
  }, []);
  const handleCopyRecord = useCallback(() => {
    if (!tab || !windowIdentifier || isEmptyArray(selectedIds)) return;

    const isComplexClone = tab.obuiappCloneChildren;
    const title = t("common.confirm");
    const message = t("modal.cloneConfirmation");

    const handleRequest = async (cloneWithChildren: boolean) => {
      setActionModal((prev) => ({ ...prev, isLoading: true }));

      const { ok, data } = await copyRecordRequest(tab, selectedIds, tab.window, cloneWithChildren);

      setActionModal((prev) => ({ ...prev, isLoading: false, isOpen: false }));

      handleCopyRecordResponse({
        ok,
        data,
        onError: () => {
          showErrorModal(t("status.copyError"), {
            saveLabel: t("common.close"),
            secondaryButtonLabel: t("modal.secondaryButtonLabel"),
          });
        },
        onRefreshParent: () => {
          triggerParentRefreshes(tab.tabLevel);
        },
        onSingleRecord: (newRecordId) => {
          const formMode = FORM_MODES.EDIT;
          const newTabFormState = getNewTabFormState(newRecordId, TAB_MODES.FORM, formMode);
          // 1. Establish new record ID in window context.
          setSelectedRecord(windowIdentifier, tabId, newRecordId);
          // 2. Navigate to form view of the clone.
          setTabFormState(windowIdentifier, tabId, newTabFormState);
          // Note: We intentionally do NOT call graph.clearSelected / graph.clearSelectedMultiple
          // here. Doing so emits "unselected", which causes table.setRowSelection({}) →
          // useTableSelection → clearSelectedRecord, wiping the newRecordId we just set.
          // The graph cache is already invalidated by the recordId change in useCurrentRecord
          // (new paramsKey), and FormView will call graph.setSelected once it loads the clone.
          // Grid refresh is handled by Table/index.tsx when it becomes visible again
          // (isVisible false→true via Effect C).
        },
        onMultipleRecords: () => {
          clearSelectedRecord(windowIdentifier, tabId);
          graph.clearSelected(tab);
          graph.clearSelectedMultiple(tab);
          // Refresh grid only on success
          onRefresh?.();
        },
      });
    };

    const buttons: ActionButton[] = [];

    if (isComplexClone) {
      buttons.push(
        {
          id: "clone",
          label: t("common.clone"),
          onClick: () => handleRequest(false),
          variant: "primary",
        },
        {
          id: "cloneWithChildren",
          label: t("common.cloneWithChildren"),
          onClick: () => handleRequest(true),
          variant: "primary",
        },
        {
          id: "cancel",
          label: t("common.cancel"),
          onClick: closeActionModal,
          variant: "secondary",
        }
      );
    } else {
      buttons.push(
        {
          id: "true",
          label: t("common.trueText"),
          onClick: () => handleRequest(true),
          variant: "primary",
        },
        {
          id: "false",
          label: t("common.falseText"),
          onClick: closeActionModal,
          variant: "secondary",
        }
      );
    }

    setActionModal({
      isOpen: true,
      title,
      message,
      buttons,
      t,
    });
  }, [
    tab,
    selectedIds,
    windowIdentifier,
    t,
    closeActionModal,
    showErrorModal,
    onRefresh,
    setSelectedRecord,
    setTabFormState,
    triggerParentRefreshes,
    clearSelectedRecord,
    tabId,
    graph,
  ]);

  /**
   * Runs the CSV export keeping the toolbar trigger in a busy state for the whole request.
   * `finally` guarantees the busy state is cleared on success, failure and fast exports alike.
   */
  const handleExportCSV = useCallback(async () => {
    if (isExporting) return;

    setIsExporting(true);
    try {
      await onExportCSV?.();
    } catch (error) {
      logger.error("Error exporting CSV:", error);
      toast.error(t("table.exportError"), {
        description: React.createElement(ToastContent, {
          message: error instanceof Error ? error.message : t("table.exportError"),
        }),
      });
    } finally {
      setIsExporting(false);
    }
  }, [isExporting, onExportCSV, t]);

  useEffect(() => {
    if (!statusModal.open && isDeleting) {
      setIsDeleting(false);
    }
  }, [statusModal.open, isDeleting]);

  const actionHandlers = useMemo<Record<string, (event?: React.MouseEvent<HTMLElement>) => void>>(
    () => ({
      CANCEL: () => {
        onBack?.();
      },
      NEW: () => {
        onNew?.();
      },
      FIND: () => {
        setSearchOpen(true);
      },
      TAB_CONTROL: () => {
        logger.info("Tab control clicked");
      },
      FILTER: () => {
        onFilter?.();
      },
      SAVE: () => {
        onSave?.({ showModal: true });
      },
      DELETE: () => {
        handleDeleteRecord();
      },
      REFRESH: () => {
        onRefresh?.();
      },
      COPILOT: () => {
        const customEvent = new CustomEvent("openCopilotWithContext", {
          detail: {
            contextString: recordContext.hasSelectedRecords ? recordContext.contextString : null,
            contextItems: recordContext.hasSelectedRecords ? recordContext.contextItems : [],
            hasContext: recordContext.hasSelectedRecords,
          },
        });
        window.dispatchEvent(customEvent);
      },
      COLUMN_FILTERS: (event?: React.MouseEvent<HTMLElement>) => {
        const buttonElement = event?.currentTarget as HTMLElement;
        onColumnFilters?.(buttonElement);
      },
      TOGGLE_TREE_VIEW: () => {
        onToggleTreeView?.();
      },
      SHOW_TABLE_AND_FORM: () => {
        onShowTableAndForm?.();
      },
      ATTACHMENT: () => {
        if (attachmentAction) {
          attachmentAction();
        } else {
          logger.info("Attachment button clicked - no action registered");
        }
      },
      EXPORT_CSV: () => {
        handleExportCSV();
      },
      SHARE_LINK: () => {
        onShareLink();
      },
      [TOOLBAR_BUTTONS_ACTIONS.COPY_RECORD]: () => {
        handleCopyRecord();
      },
      [TOOLBAR_BUTTONS_ACTIONS.PRINT_RECORD]: async () => {
        await onPrintRecord?.();
      },
      [TOOLBAR_BUTTONS_ACTIONS.ADVANCED_FILTERS]: (event?: React.MouseEvent<HTMLElement>) => {
        onAdvancedFilters?.(event?.currentTarget);
      },
      INITIALIZE_RX_SERVICES: async () => {
        try {
          const baseUrl = "/api/erp/org.openbravo.client.kernel";
          const queryParams = new URLSearchParams();
          queryParams.set("_action", "com.etendoerp.etendorx.actionhandler.InitializeRXServices");

          const apiUrl = `${baseUrl}?${queryParams.toString()}`;

          const response = await sessionAwareFetch(apiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json;charset=UTF-8",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({}),
            // A failure is shown in the process error toast.
            handlesOwnError: true,
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText || "Execution failed");
          }

          const result = await response.json();

          const { severity, text, refreshGrid } = result.severity ? result : result.message || result;

          const isSuccess = severity === "success";

          let finalMessage = text;
          if (finalMessage?.includes("Process completed successfully<br/>")) {
            finalMessage = finalMessage.replace("Process completed successfully<br/>", "");
          }

          if (isSuccess && refreshGrid) {
            finalMessage += `<br/>${t("process.refreshGrid") || "Refresh the grid to see the changes."}`;
          }

          if (isSuccess) {
            toast.success(t("process.completedSuccessfully"), {
              description: React.createElement(ToastContent, { message: finalMessage }),
            });
          } else {
            toast.error(t("process.processError"), {
              description: React.createElement(ToastContent, { message: finalMessage }),
            });
          }

          if (isSuccess && refreshGrid) {
            onRefresh?.();
          }
        } catch (error) {
          logger.error("Error initializing RX services:", error);
          toast.error(t("process.processError"), {
            description: React.createElement(ToastContent, {
              message: error instanceof Error ? error.message : "Unknown error",
            }),
          });
        }
      },
    }),
    [
      onBack,
      onNew,
      onFilter,
      onSave,
      t,
      onRefresh,
      recordContext,
      onColumnFilters,
      onToggleTreeView,
      onShowTableAndForm,
      handleDeleteRecord,
      attachmentAction,
      handleExportCSV,
      onShareLink,
      handleCopyRecord,
      onPrintRecord,
      onAdvancedFilters,
      token,
    ]
  );

  const handleAction = useCallback(
    (action: string, _button?: ToolbarButtonMetadata, event?: React.MouseEvent<HTMLElement>) => {
      if (isDeleting) {
        return;
      }

      const handler = actionHandlers[action];
      if (handler) {
        handler(event);
        return;
      }

      console.warn(`[useToolbarConfig ${tabId}] No handler found for action: ${action}`);
    },
    [actionHandlers, isDeleting, tabId]
  );

  const handleSearch = useCallback(
    (query: string) => {
      setSearchValue(query);
      setSearchQuery(query);
    },
    [setSearchQuery]
  );

  return useMemo(
    () => ({
      handleAction,
      searchOpen,
      setSearchOpen,
      handleSearch,
      searchValue,
      setSearchValue,
      deleteLoading,
      statusModal,
      confirmAction,
      handleConfirm,
      handleCancelConfirm,
      hideStatusModal,
      isDeleting,
      isExporting,
      actionHandlers,
      selectedRecord,
      selectedMultiple,
      selectedIds,
      selectedRecordId,
      actionModal,
      closeActionModal,
    }),
    [
      handleAction,
      handleSearch,
      searchOpen,
      searchValue,
      deleteLoading,
      statusModal,
      confirmAction,
      handleConfirm,
      handleCancelConfirm,
      hideStatusModal,
      isDeleting,
      isExporting,
      actionHandlers,
      selectedRecord,
      selectedMultiple,
      selectedIds,
      selectedRecordId,
      actionModal,
      closeActionModal,
    ]
  );
};
