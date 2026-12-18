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

import { useFieldSummaryDefaults } from "@/hooks/table/useFieldSummaryDefaults";
import { useDatasourceContext, useGridHasRows } from "@/contexts/datasourceContext";
import { useTabContext } from "@/contexts/tab";
import { useToolbarContext } from "@/contexts/ToolbarContext";
import { useTabRefreshContext } from "@/contexts/TabRefreshContext";
import { useIsActiveTab } from "@/contexts/ActiveTabContext";
import type { ToolbarButtonMetadata } from "@/hooks/Toolbar/types";
import { useSelected } from "@/hooks/useSelected";
import { useSelectedRecord } from "@/hooks/useSelectedRecord";
import { useSelectedRecords } from "@/hooks/useSelectedRecords";
import { useUserStore } from "@/stores/userStore";
import { isWindowPersonalizationBlocked } from "@/utils/preferences/classicPreferences";
import { EMPTY_ARRAY } from "@/utils/defaults";
import ConfirmModal from "@workspaceui/componentlibrary/src/components/StatusModal/ConfirmModal";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useProcessButton } from "../../hooks/Toolbar/useProcessButton";
import { useProcessExecution } from "../../hooks/Toolbar/useProcessExecution";
import { useToolbar } from "../../hooks/Toolbar/useToolbar";
import { useToolbarConfig } from "../../hooks/Toolbar/useToolbarConfig";
import { useTranslation } from "../../hooks/useTranslation";
import ProcessIframeModal from "../ProcessModal/Iframe";
import ProcessDefinitionModal from "../ProcessModal/ProcessDefinitionModal";
import {
  isProcessActionButton,
  type ProcessActionButton,
  type ProcessButton,
  ProcessButtonType,
  type ProcessDefinitionButton,
  type ProcessResponse,
} from "../ProcessModal/types";
import { LegacyProcessUnresolvedError } from "@/utils/processes/manual/errors";
import EmailSendModal, { type EmailFormData } from "./Modals/EmailSendModal";
import { useAuditTrail } from "@/hooks/Toolbar/useAuditTrail";
import { useToolbarShortcuts } from "@/hooks/Toolbar/useToolbarShortcuts";
import ProcessMenu from "./Menus/ProcessMenu";
import SaveViewMenu from "./Menus/SaveViewMenu";
import PersonalizeFormModal from "../Form/PersonalizeForm/PersonalizeFormModal";
import SearchPortal from "./SearchPortal";
import TopToolbar from "./TopToolbar/TopToolbar";
import ToolbarSkeleton from "../Skeletons/ToolbarSkeleton";
import { getToolbarSections } from "@/utils/toolbar/utils";
import { getDefaultImplicitFilter } from "@/utils/table/utils";
import { isTreeModeSupported } from "@/utils/table/treeMode";
import { createProcessMenuButton, isProcessButtonEnabled } from "@/utils/toolbar/process-button/utils";
import type { ToolbarProps } from "./types";
import type { Tab } from "@workspaceui/api-client/src/api/types";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import { FORM_MODES, TAB_MODES } from "@/utils/url/constants";
import { useWindowStore } from "@/stores/windowStore";
import { useCurrentWindowIdentifier } from "@/contexts/CurrentWindowContext";
import ActionModal from "@workspaceui/componentlibrary/src/components/ActionModal";
import { PROCESS_TYPES } from "@/utils/processes/definition/constants";
import { TOOLBAR_BUTTONS_ACTIONS } from "@/utils/toolbar/constants";
import { toast } from "sonner";
import { ToastContent } from "@/components/ToastContent";
import { useTableStatePersistenceTab } from "@/hooks/useTableStatePersistenceTab";
import { useAutoApplyDefaultView } from "@/hooks/useAutoApplyDefaultView";
import { useApplyViewState } from "@/hooks/useApplyViewState";
import { sessionAwareFetch } from "@/utils/session/sessionAwareFetch";

const ToolbarCmp: React.FC<ToolbarProps> = ({
  windowId,
  isFormView = false,
  isSplitView = false,
  isFocused = false,
}) => {
  // Toolbar row element: the search box opens under it, inside the content area.
  const [toolbarRow, setToolbarRow] = useState<HTMLDivElement | null>(null);
  const [openIframeModal, setOpenIframeModal] = useState(false);
  const [showProcessDefinitionModal, setShowProcessDefinitionModal] = useState(false);
  const [processResponse, setProcessResponse] = useState<ProcessResponse | null>(null);
  const [selectedProcessActionButton, setSelectedProcessActionButton] = useState<ProcessButton | null>(null);
  const [selectedProcessDefinitionButton, setSelectedProcessDefinitionButton] =
    useState<ProcessDefinitionButton | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailConfig, setEmailConfig] = useState<Record<string, unknown> | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const { refetchDatasource } = useDatasourceContext();
  const { triggerParentRefreshes } = useTabRefreshContext();
  const { tab, parentTab, parentRecord, hasFormChanges } = useTabContext();
  const hasGridRows = useGridHasRows(tab?.id);
  const {
    buttons,
    processButtons,
    readOnlyProcessButtonIds,
    loading,
    refetch: refetchToolbar,
  } = useToolbar(windowId, tab?.id);
  const { saveButtonState, isImplicitFilterApplied, isAdvancedFilterApplied } = useToolbarContext();
  const { graph } = useSelected();
  const windowIdentifier = useCurrentWindowIdentifier();

  // Zustand store — stable action/getter references
  const getTabFormState = useCallback((windowIdentifier: string, tabId: string) => {
    return useWindowStore.getState().windows[windowIdentifier]?.tabs[tabId]?.form;
  }, []);
  // Reactive: REFRESH is blocked while a record is still being created.
  const tabFormMode = useWindowStore((s) => s.windows[windowIdentifier]?.tabs[tab?.id ?? ""]?.form?.formMode);
  const isNewRecord = tabFormMode === FORM_MODES.NEW;
  const clearChildrenSelections = useWindowStore((s) => s.clearChildrenSelections);
  const { executeProcess } = useProcessExecution();
  const { t } = useTranslation();
  // The flag flips twice on every selection and only disables the process button: a hidden tab has none on screen
  const isActiveTab = useIsActiveTab();
  const isSessionSyncLoading = useUserStore((s) => isActiveTab && s.isSessionSyncLoading);
  const isCopilotInstalled = useUserStore((s) => s.isCopilotInstalled);
  const userLevel = useUserStore((s) => s.currentRole?.userLevel);
  const session = useUserStore((s) => s.session);
  const token = useUserStore((s) => s.token);
  const selectedParentItems = useSelectedRecords(parentTab as Tab);

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [saveViewAnchorEl, setSaveViewAnchorEl] = useState<HTMLElement | null>(null);
  const [personalizeFormOpen, setPersonalizeFormOpen] = useState(false);
  const [isProcessRefreshing, setIsProcessRefreshing] = useState(false);

  const selectedRecord = useSelectedRecord(tab);
  const selectedRecords = useSelectedRecords(tab) || [];
  const { openAuditTrail } = useAuditTrail({
    tab,
    selectedRecords,
    isNewRecord,
  });
  const hasParentTab = !!tab?.parentTabId;
  // The grid's summaries start with the dictionary ones: saved views capture them as the grid shows them.
  const fieldSummaryDefaults = useFieldSummaryDefaults(tab);
  const {
    tableColumnFilters,
    tableColumnVisibility,
    tableColumnSorting,
    tableColumnOrder,
    tableColumnGrouping,
    tableColumnSizing,
    tableColumnPinning,
    tableColumnSummaries,
    tableTreeView,
    activeLevels,
    activeTabsByLevel,
    isImplicitFilterApplied: storeImplicitFilterApplied,
  } = useTableStatePersistenceTab({
    windowIdentifier,
    tabId: tab?.id ?? "",
    defaultSummaries: fieldSummaryDefaults,
  });

  // Effective implicit-filter value (windowStore state ?? metadata default) and the metadata
  // default itself — the SAME source of truth the datasource uses. Saved views must capture
  // this, NOT the toolbar's `isImplicitFilterApplied` which is inflated by `hasIdFilter` and
  // meant only for the button's visual state (ETP-4381).
  // Reads the cached window metadata (a JSON.parse of the whole window): once per tab, not per render.
  const defaultImplicitFilterApplied = useMemo(() => (tab ? getDefaultImplicitFilter(tab) : true), [tab]);
  const effectiveImplicitFilterApplied = storeImplicitFilterApplied ?? defaultImplicitFilterApplied;
  const parentId = parentRecord?.id?.toString();
  const isTreeNodeView = isTreeModeSupported(tab) ? true : undefined;

  const {
    handleAction,
    searchOpen,
    setSearchOpen,
    handleSearch,
    searchValue,
    setSearchValue,
    confirmAction,
    handleConfirm,
    handleCancelConfirm,
    actionModal,
    closeActionModal,
    isExporting,
  } = useToolbarConfig({ windowId, tabId: tab?.id, parentId, isFormView });

  const { handleProcessClick } = useProcessButton(executeProcess, refetchToolbar);
  const { formViewRefetch } = useToolbarContext();

  // State for temporary filter tooltip
  const [showFilterTooltip, setShowFilterTooltip] = useState(false);
  const [showShareLinkTooltip, setShowShareLinkTooltip] = useState(false);

  // Check if any child tab is fully expanded
  const isChildTabExpanded = useMemo(() => {
    if (!tab?.id) return false;
    return activeLevels.includes(1) && activeTabsByLevel.has(1);
  }, [activeLevels, activeTabsByLevel, tab?.id]);

  // Manage temporary filter tooltip visibility
  useEffect(() => {
    // Do not show tooltip if a child tab is expanded/visible
    if (isChildTabExpanded) {
      setShowFilterTooltip(false);
      return;
    }

    if (isImplicitFilterApplied) {
      setShowFilterTooltip(true);
      const timer = setTimeout(() => {
        setShowFilterTooltip(false);
      }, 3000);
      return () => clearTimeout(timer);
    }

    setShowFilterTooltip(false);
  }, [isImplicitFilterApplied, isChildTabExpanded]);

  const handleMenuToggle = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!anchorEl) {
        setAnchorEl(event.currentTarget);
      } else {
        setAnchorEl(null);
      }
    },
    [anchorEl]
  );

  const handleMenuClose = useCallback(() => {
    setAnchorEl(null);
  }, []);

  const handleLegacyUnresolved = useCallback(() => {
    toast.error(t("process.legacyProcessUnresolved.title"), {
      description: t("process.legacyProcessUnresolved.description"),
    });
  }, [t]);

  const runProcessAction = useCallback(
    async (button: ProcessActionButton, recordId: string) => {
      try {
        const response = await handleProcessClick(button, recordId);
        setProcessResponse(response);
        setSelectedProcessActionButton(button);
        if (response.showInIframe) {
          setOpenIframeModal(true);
        }
      } catch (error) {
        if (error instanceof LegacyProcessUnresolvedError) {
          handleLegacyUnresolved();
          return;
        }
        throw error;
      }
    },
    [handleProcessClick, handleLegacyUnresolved]
  );

  const handleSaveViewMenuToggle = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!saveViewAnchorEl) {
        setSaveViewAnchorEl(event.currentTarget);
      } else {
        setSaveViewAnchorEl(null);
      }
    },
    [saveViewAnchorEl]
  );

  const handleSaveViewMenuClose = useCallback(() => {
    setSaveViewAnchorEl(null);
  }, []);

  const handleClosePersonalizeForm = useCallback(() => setPersonalizeFormOpen(false), []);

  const { currentLayout, handleApplyView, handleAutoApplyView, handleApplyColumnConfiguration, handleResetToStandard } =
    useApplyViewState({ windowIdentifier, tabId: tab?.id ?? "" });

  useAutoApplyDefaultView({
    tabId: tab?.id ?? "",
    windowIdentifier,
    onApplyView: handleAutoApplyView,
    onApplyColumnConfiguration: handleApplyColumnConfiguration,
  });

  const handleProcessMenuClick = useCallback(
    async (button: ProcessButton) => {
      const record = selectedRecord || selectedRecords[0];
      // Safety net: a disabled menu entry never runs its process (role access or read-only logic).
      if (!record || !isProcessButtonEnabled(button, readOnlyProcessButtonIds)) return;

      if (isProcessActionButton(button)) {
        await runProcessAction(button, String(record.id));
      } else if (ProcessButtonType.PROCESS_DEFINITION in button) {
        setSelectedProcessDefinitionButton(button);
        setShowProcessDefinitionModal(true);
      } else {
        throw new Error("Unknown process type");
      }

      handleMenuClose();
    },
    [handleMenuClose, runProcessAction, selectedRecord, selectedRecords, readOnlyProcessButtonIds]
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchValue(value);
      handleSearch(value);
    },
    [handleSearch, setSearchValue]
  );

  const handleCloseProcess = useCallback(() => {
    setOpenIframeModal(false);
    setProcessResponse(null);
    setSelectedProcessActionButton(null);
  }, []);

  const handleCloseProcessDefinitionModal = useCallback(() => {
    setShowProcessDefinitionModal(false);
    setSelectedProcessDefinitionButton(null);
  }, []);

  const processChildTabsInFormView = useCallback(
    (childTabs: (typeof tab)[], windowIdentifier: string) => {
      const childTabIdsInFormView: string[] = [];

      for (const childTab of childTabs) {
        const childTabFormState = getTabFormState(windowIdentifier, childTab.id);
        const isChildInFormView = childTabFormState?.mode === TAB_MODES.FORM && !!childTabFormState?.recordId;

        if (isChildInFormView) {
          childTabIdsInFormView.push(childTab.id);
        }
      }

      return childTabIdsInFormView;
    },
    [getTabFormState]
  );

  const handleCompleteRefresh = useCallback(async () => {
    setIsProcessRefreshing(true);
    try {
      const childTabs = graph.getChildren(tab);
      const childTabIdsInFormView: string[] = [];
      const hasChildTabs = childTabs && childTabs.length > 0;

      if (hasChildTabs && windowIdentifier) {
        childTabIdsInFormView.push(...processChildTabsInFormView(childTabs, windowIdentifier));
      }

      if (isFormView && formViewRefetch) {
        await formViewRefetch();
      }
      // In split view the grid stays on screen next to the form, so it must be
      // refreshed too; in form-only mode the form refetch above is enough.
      if (!isFormView || isSplitView) {
        await refetchDatasource(tab.id);
      }

      if (hasChildTabs) {
        await Promise.all(childTabs.map((childTab) => refetchDatasource(childTab.id)));
      }

      Metadata.clearToolbarCache();
      await refetchToolbar();

      // A process run from a child tab can change its parents (the current balance of a financial account after
      // Process on a transaction, the totals or status of a document): they show their current values, as in
      // Classic, whatever kind of process it was (ETC-58)
      if (tab.tabLevel > 0) {
        await triggerParentRefreshes(tab.tabLevel);
      }

      if (childTabIdsInFormView.length > 0 && windowIdentifier) {
        clearChildrenSelections(windowIdentifier, childTabIdsInFormView);
      }
    } finally {
      setIsProcessRefreshing(false);
    }
  }, [
    graph,
    refetchToolbar,
    refetchDatasource,
    tab,
    isFormView,
    isSplitView,
    formViewRefetch,
    windowIdentifier,
    processChildTabsInFormView,
    clearChildrenSelections,
    triggerParentRefreshes,
  ]);

  const handleCloseSearch = useCallback(() => setSearchOpen(false), [setSearchOpen]);

  const handleCloseEmailModal = useCallback(() => {
    setEmailModalOpen(false);
    setEmailConfig(null);
  }, []);

  const handleOpenEmailModal = useCallback(async () => {
    if (!selectedRecord?.id || !tab?.id) return;
    try {
      const response = await sessionAwareFetch(
        `/api/erp/meta/email/config?recordId=${String(selectedRecord.id)}&tabId=${tab.id}`,
        // A failure is shown in its own toast.
        { headers: { Authorization: `Bearer ${token}` }, handlesOwnError: true }
      );
      const configResult = await response.json();
      if (!response.ok || configResult.success === false) {
        toast.error(t("process.processError"), {
          description: (
            <ToastContent
              message={configResult.message || configResult.error || t("errors.internalServerError.title")}
              data-testid="ToastContent__a2dd07"
            />
          ),
        });
        return;
      }
      setEmailConfig(configResult);
      setEmailModalOpen(true);
    } catch (e) {
      toast.error(t("errors.internalServerError.title"), {
        description: (
          <ToastContent
            message={e instanceof Error ? e.message : t("errors.internalServerError.title")}
            data-testid="ToastContent__a2dd07"
          />
        ),
      });
    }
  }, [tab, selectedRecord, token, t]);

  const handleEmailSend = useCallback(
    async (data: EmailFormData, files: File[], recordAttachmentIds: string[]) => {
      if (!selectedRecord?.id || !tab?.id) return;
      setIsSendingEmail(true);
      try {
        // The email/send endpoint reads each value as its own top-level request field.
        const fields: Record<string, string> = {
          recordId: String(selectedRecord.id),
          tabId: tab.id,
          to: data.to,
          cc: data.cc ?? "",
          bcc: data.bcc ?? "",
          replyTo: data.replyTo ?? "",
          subject: data.subject,
          notes: data.body ?? "",
          archive: data.archive ? "Y" : "N",
          templateId: data.templateId ?? "",
        };
        // Without uploaded files the values go as a urlencoded body: the secure web services servlet
        // reads multipart bodies before the endpoint does, which would leave the endpoint with no fields.
        let body: FormData | URLSearchParams;
        if (files.length > 0) {
          const formData = new FormData();
          for (const [name, value] of Object.entries(fields)) {
            formData.append(name, value);
          }
          for (const attId of recordAttachmentIds) {
            formData.append("recordAttachmentId", attId);
          }
          // Uploaded files must be named "attachment*" to be accepted by the endpoint.
          files.forEach((file, index) => {
            formData.append(`attachment${index}`, file);
          });
          body = formData;
        } else {
          const urlParams = new URLSearchParams(fields);
          for (const attId of recordAttachmentIds) {
            urlParams.append("recordAttachmentId", attId);
          }
          body = urlParams;
        }
        const response = await sessionAwareFetch("/api/erp/meta/email/send", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
          // A failure is shown in its own toast and the modal stays open.
          handlesOwnError: true,
        });
        const result = await response.json();
        if (!response.ok || result.success === false) {
          toast.error(t("process.processError"), {
            description: (
              <ToastContent message={result.message || result.error || ""} data-testid="ToastContent__a2dd07" />
            ),
          });
          return;
        }
        toast.success(t("email.successMessage"));
        handleCloseEmailModal();
      } catch (e) {
        toast.error(t("errors.internalServerError.title"), {
          description: (
            <ToastContent message={e instanceof Error ? e.message : ""} data-testid="ToastContent__a2dd07" />
          ),
        });
      } finally {
        setIsSendingEmail(false);
      }
    },
    [selectedRecord, tab, token, t, handleCloseEmailModal]
  );

  const handleFetchEmailAttachments = useCallback(async () => {
    if (!selectedRecord?.id || !tab?.id) return [];
    try {
      const response = await sessionAwareFetch(
        `/api/erp/meta/email/attachments?recordId=${String(selectedRecord.id)}&tabId=${tab.id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await response.json();
      return (data.attachments ?? []) as { id: string; name: string }[];
    } catch {
      return [];
    }
  }, [selectedRecord, tab, token]);

  const handleActionWithTooltip = useCallback(
    (action: string, button: ToolbarButtonMetadata, event?: React.MouseEvent<HTMLElement>) => {
      if (action === "SHARE_LINK") {
        setShowShareLinkTooltip(true);
        setTimeout(() => {
          setShowShareLinkTooltip(false);
        }, 2000);
      }
      if (action === TOOLBAR_BUTTONS_ACTIONS.SEND_MAIL) {
        handleOpenEmailModal();
        return;
      }
      if (action === "SAVE_VIEW") {
        handleSaveViewMenuToggle(event as React.MouseEvent<HTMLButtonElement>);
        return;
      }
      if (action === TOOLBAR_BUTTONS_ACTIONS.SHOW_AUDIT_TRAIL) {
        openAuditTrail();
        return;
      }
      if (action === TOOLBAR_BUTTONS_ACTIONS.PERSONALIZE_FORM) {
        setPersonalizeFormOpen(true);
        return;
      }
      handleAction(action, button, event);
    },
    [handleAction, handleOpenEmailModal, handleSaveViewMenuToggle, openAuditTrail]
  );

  const toolbarConfig = useMemo(() => {
    const hasSelectedRecord = !!selectedRecord?.id;
    const selectedRecordsLength = selectedRecords.length;
    const hasParentRecordSelected = !hasParentTab || selectedParentItems.length === 1;

    const baseConfig = getToolbarSections({
      buttons: buttons as ToolbarButtonMetadata[],
      onAction: handleActionWithTooltip,
      isFormView: isFormView,
      isSplitView: isSplitView,
      isTreeNodeView: isTreeNodeView,
      hasFormChanges: hasFormChanges,
      isNewRecord: isNewRecord,
      hasParentRecordSelected: hasParentRecordSelected,
      isCopilotInstalled: isCopilotInstalled,
      saveButtonState: saveButtonState,
      session: session,
      isImplicitFilterApplied: isImplicitFilterApplied,
      showFilterTooltip: showFilterTooltip,
      showShareLinkTooltip: showShareLinkTooltip,
      tab: tab,
      selectedRecordsLength: selectedRecordsLength,
      selectedRecords: selectedRecords,
      t: t,
      isAdvancedFilterApplied: isAdvancedFilterApplied,
      isExporting: isExporting,
      isTreeView: Boolean(tableTreeView),
      hasGridRows: hasGridRows,
      isPersonalizationBlocked: isWindowPersonalizationBlocked(tab.window, userLevel),
    });

    const config = {
      ...baseConfig,
      isItemSelected: hasSelectedRecord,
      processButton:
        processButtons.length > 0
          ? createProcessMenuButton(
              processButtons.length,
              hasSelectedRecord,
              handleMenuToggle,
              t,
              anchorEl,
              isSessionSyncLoading || isProcessRefreshing
            )
          : undefined,
    };

    return config;
  }, [
    buttons,
    tab,
    isTreeNodeView,
    isFormView,
    isSplitView,
    selectedRecord?.id,
    selectedRecords,
    processButtons.length,
    t,
    handleActionWithTooltip,
    handleMenuToggle,
    anchorEl,
    hasParentTab,
    selectedParentItems,
    hasFormChanges,
    isNewRecord,
    saveButtonState,
    isSessionSyncLoading,
    isCopilotInstalled,
    session,
    isImplicitFilterApplied,
    showFilterTooltip,
    showShareLinkTooltip,
    isAdvancedFilterApplied,
    isProcessRefreshing,
    isExporting,
    tableTreeView,
    hasGridRows,
    userLevel,
  ]);

  useToolbarShortcuts(toolbarConfig, isFocused);

  if (loading) {
    return <ToolbarSkeleton data-testid="ToolbarSkeleton__a2dd07" />;
  }

  const topToolbar = <TopToolbar {...toolbarConfig} rootRef={setToolbarRow} data-testid="TopToolbar__a2dd07" />;

  return (
    <>
      {topToolbar}
      {(!isFormView || isSplitView) && tab?.id && (
        <SaveViewMenu
          anchorEl={saveViewAnchorEl}
          onClose={handleSaveViewMenuClose}
          tabId={tab.id}
          windowId={tab.window}
          currentFilters={tableColumnFilters}
          currentVisibility={tableColumnVisibility}
          currentSorting={tableColumnSorting}
          currentOrder={tableColumnOrder}
          currentGrouping={tableColumnGrouping}
          currentSizing={tableColumnSizing}
          currentPinning={tableColumnPinning}
          currentLayout={currentLayout}
          currentSummaries={tableColumnSummaries}
          defaultSummaries={fieldSummaryDefaults}
          currentTreeView={tableTreeView}
          isImplicitFilterApplied={effectiveImplicitFilterApplied}
          defaultImplicitFilterApplied={defaultImplicitFilterApplied}
          onApplyView={handleApplyView}
          onResetToStandard={handleResetToStandard}
          data-testid="SaveViewMenu__a2dd07"
        />
      )}
      {personalizeFormOpen && tab?.id && (
        <PersonalizeFormModal
          tab={tab}
          onClose={handleClosePersonalizeForm}
          data-testid="PersonalizeFormModal__a2dd07"
        />
      )}
      {confirmAction && (
        <ConfirmModal
          open={!!confirmAction}
          confirmText={confirmAction.confirmText}
          onConfirm={handleConfirm}
          onCancel={handleCancelConfirm}
          saveLabel={confirmAction.saveLabel || t("common.confirm")}
          secondaryButtonLabel={confirmAction.secondaryButtonLabel || t("common.cancel")}
          data-testid="ConfirmModal__a2dd07"
        />
      )}
      {processButtons.length > 0 && (
        <ProcessMenu
          anchorEl={anchorEl}
          onClose={handleMenuClose}
          processButtons={processButtons}
          onProcessClick={handleProcessMenuClick}
          selectedRecord={selectedRecord}
          hasSelection={!!(selectedRecord || selectedRecords.length > 0)}
          readOnlyButtonIds={readOnlyProcessButtonIds}
          data-testid="ProcessMenu__a2dd07"
        />
      )}
      {searchOpen && (!isFormView || isSplitView) && (
        <SearchPortal
          isOpen={searchOpen}
          searchValue={searchValue}
          onSearchChange={handleSearchChange}
          onClose={handleCloseSearch}
          placeholder={t("table.placeholders.search")}
          autoCompleteTexts={EMPTY_ARRAY}
          anchorEl={toolbarRow}
          data-testid="SearchPortal__a2dd07"
        />
      )}
      <ProcessIframeModal
        isOpen={openIframeModal}
        onClose={handleCloseProcess}
        url={processResponse?.iframeUrl}
        formParams={processResponse?.iframeFormParams ?? null}
        title={selectedProcessActionButton?.name}
        onProcessSuccess={handleCompleteRefresh}
        tabId={tab.id}
        data-testid="ProcessIframeModal__a2dd07"
      />
      <ProcessDefinitionModal
        type={PROCESS_TYPES.PROCESS_DEFINITION}
        open={showProcessDefinitionModal}
        onClose={handleCloseProcessDefinitionModal}
        button={selectedProcessDefinitionButton}
        onSuccess={handleCompleteRefresh}
        onError={handleCompleteRefresh}
        data-testid="ProcessDefinitionModal__a2dd07"
      />
      {actionModal.isOpen && (
        <ActionModal
          isOpen={actionModal.isOpen}
          title={actionModal.title}
          message={actionModal.message}
          buttons={actionModal.buttons}
          onClose={closeActionModal}
          isLoading={actionModal.isLoading}
          t={t}
          data-testid="ActionModal__a2dd07"
        />
      )}
      <EmailSendModal
        isOpen={emailModalOpen}
        onClose={handleCloseEmailModal}
        onSend={handleEmailSend}
        onFetchRecordAttachments={handleFetchEmailAttachments}
        loading={isSendingEmail}
        initialData={emailConfig ?? undefined}
        data-testid="EmailSendModal__a2dd07"
      />
    </>
  );
};

export const Toolbar = ToolbarCmp;
export default Toolbar;
