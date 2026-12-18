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

"use client";

import { useLanguage } from "@/contexts/language";
import type { Language } from "@/contexts/types";
import { UserContext } from "@/contexts/user";
import { useUserStore } from "@/stores/userStore";
import { logger } from "@/utils/logger";
import PersonIcon from "@workspaceui/componentlibrary/src/assets/icons/user.svg";
import { CopilotButton, CopilotPopup } from "@workspaceui/componentlibrary/src/components";
import Nav from "@workspaceui/componentlibrary/src/components/Nav/Nav";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSaveAsDefault } from "@/components/ProfileModal/useSaveAsDefault";
import { sections } from "../mocks";
import { useTranslation } from "../hooks/useTranslation";
import ProfileModal from "./ProfileModal/ProfileModal";
import { useAssistants } from "@/hooks/useAssistants";
import { useCopilotLabels } from "@/hooks/useCopilotLabels";
import { useCopilot } from "@/hooks/useCopilot";
import { buildContextString } from "@/utils/contextUtils";
import type { ContextItem } from "@/hooks/types";
import ConfigurationSection from "./Header/ConfigurationSection";
import HelpAccess from "./Header/HelpAccess";
import AlertsButton from "./Header/AlertsButton";
import ProcessMonitorButton from "./ProcessMonitor/ProcessMonitorButton";

const Navigation: React.FC = () => {
  const { t } = useTranslation();
  const { setDefaultConfiguration, changeProfile, changePassword } = useContext(UserContext);
  const currentRole = useUserStore((s) => s.currentRole);
  const currentOrganization = useUserStore((s) => s.currentOrganization);
  const profile = useUserStore((s) => s.profile);
  const currentWarehouse = useUserStore((s) => s.currentWarehouse);
  const currentClient = useUserStore((s) => s.currentClient);
  const roles = useUserStore((s) => s.roles);
  const languages = useUserStore((s) => s.languages);
  const isCopilotInstalled = useUserStore((s) => s.isCopilotInstalled);
  const token = useUserStore((s) => s.token);
  const { saveAsDefault, onSaveAsDefaultChange, onProfileApplied } = useSaveAsDefault();
  const { language, setLanguage, getFlag } = useLanguage();

  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotExpanded, setCopilotExpanded] = useState(false);
  const [pendingContextString, setPendingContextString] = useState<string | null>(null);
  const [pendingContextItems, setPendingContextItems] = useState<ContextItem[]>([]);

  const {
    filteredAssistants,
    hasFeaturedAssistants,
    showOnlyFeatured,
    resetFeaturedFilter,
    toggleFeaturedFilter,
    getAssistants,
    invalidateCache,
    isLoading: isLoadingAssistants,
  } = useAssistants();
  const { labels, getLabels } = useCopilotLabels();

  const handleCopilotOpen = useCallback(() => {
    setCopilotOpen(true);
    resetFeaturedFilter();
    getAssistants();
  }, [getAssistants, resetFeaturedFilter]);

  const handleCopilotOpenWithContext = useCallback(
    (contextString: string, contextItems: ContextItem[]) => {
      setPendingContextString(contextString);
      setPendingContextItems(contextItems);
      setCopilotOpen(true);
      resetFeaturedFilter();
      getAssistants();
    },
    [getAssistants, resetFeaturedFilter]
  );

  const handleCopilotClose = useCallback(() => {
    setCopilotOpen(false);
    setPendingContextString(null);
    setPendingContextItems([]);
  }, []);

  const handleCopilotToggleExpanded = useCallback(() => {
    setCopilotExpanded(!copilotExpanded);
  }, [copilotExpanded]);

  const languagesWithFlags = useMemo(() => {
    return languages.map((lang) => ({
      ...lang,
      flagEmoji: getFlag(lang.language as Language),
      displayName: `${getFlag(lang.language as Language)} ${lang.name}`,
    }));
  }, [languages, getFlag]);

  const flagString = getFlag(language);

  const {
    messages,
    selectedAssistant,
    isLoading,
    files,
    handleSendMessage,
    handleSelectAssistant,
    handleResetConversation,
    handleFileUpload,
    handleRemoveFile,
    conversations,
    conversationsLoading,
    archivedConversations,
    archivedLoading,
    archiveExpanded,
    searchQuery,
    loadConversations,
    toggleArchiveExpanded,
    handleSelectConversation,
    renameConversation,
    deleteConversation,
    restoreConversation,
    permanentDeleteConversation,
    setSearchQuery,
  } = useCopilot();

  const handleCopilotSendMessage = useCallback(
    (message: string, _files?: File[]) => {
      if (pendingContextString) {
        const messageWithContext = `${pendingContextString}\n\n${message}`;
        handleSendMessage(messageWithContext);
        setPendingContextString(null);
        setPendingContextItems([]);
      } else {
        handleSendMessage(message);
      }
    },
    [pendingContextString, handleSendMessage]
  );

  const handleRemoveContext = useCallback(
    (contextId: string) => {
      setPendingContextItems((items) => {
        const newItems = items.filter((item) => item.id !== contextId);

        if (newItems.length === 0) {
          setPendingContextString(null);
        } else {
          const newContextString = buildContextString({
            contextItems: newItems,
            registersText: t("copilot.contextPreview.selectedRegisters"),
          });
          setPendingContextString(newContextString);
        }

        return newItems;
      });
    },
    [t]
  );

  useEffect(() => {
    getLabels();
  }, [getLabels]);

  useEffect(() => {
    if (token) {
      if (copilotOpen) {
        handleCopilotClose();
      }

      invalidateCache();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    const handleCopilotWithContext = (event: CustomEvent) => {
      const { contextString, contextItems, hasContext } = event.detail;
      if (hasContext) {
        handleCopilotOpenWithContext(contextString, contextItems);
      } else {
        handleCopilotOpen();
      }
    };

    window.addEventListener("openCopilotWithContext", handleCopilotWithContext as EventListener);

    return () => {
      window.removeEventListener("openCopilotWithContext", handleCopilotWithContext as EventListener);
    };
  }, [handleCopilotOpen, handleCopilotOpenWithContext]);

  if (!currentRole) {
    return null;
  }

  return (
    <>
      <Nav data-testid="Nav__120cc9">
        <AlertsButton data-testid="AlertsButton__120cc9" />
        <ProcessMonitorButton data-testid="ProcessMonitorButton__120cc9" />
        {isCopilotInstalled && (
          <CopilotButton
            onClick={handleCopilotOpen}
            disabled={!isCopilotInstalled}
            tooltip={t("navigation.copilotTooltip")}
            data-testid="CopilotButton__120cc9"
          />
        )}
        <ConfigurationSection data-testid="ConfigurationSection__120cc9" />
        <HelpAccess data-testid="HelpAccess__120cc9" />
        <ProfileModal
          icon={<PersonIcon className="w-5 h-5" data-testid="PersonIcon__120cc9" />}
          sections={sections}
          section={""}
          translations={{
            saveAsDefault: t("navigation.profile.saveAsDefault"),
          }}
          currentRole={currentRole}
          currentWarehouse={currentWarehouse}
          currentOrganization={currentOrganization}
          roles={roles}
          saveAsDefault={saveAsDefault}
          onSaveAsDefaultChange={onSaveAsDefaultChange}
          onProfileApplied={onProfileApplied}
          onLanguageChange={setLanguage}
          language={language}
          languagesFlags={flagString}
          changeProfile={changeProfile}
          onSetDefaultConfiguration={setDefaultConfiguration}
          onPasswordChange={changePassword}
          logger={logger}
          languages={languagesWithFlags}
          userName={profile.name}
          userEmail={profile.email}
          userPhotoUrl={profile.image}
          data-testid="ProfileModal__120cc9"
          currentClient={currentClient}
        />
      </Nav>
      <CopilotPopup
        open={copilotOpen && isCopilotInstalled}
        onClose={handleCopilotClose}
        assistants={filteredAssistants}
        labels={labels}
        isExpanded={copilotExpanded}
        onToggleExpanded={handleCopilotToggleExpanded}
        messages={messages}
        selectedAssistant={selectedAssistant}
        isLoading={isLoading}
        onSelectAssistant={handleSelectAssistant}
        onSendMessage={handleCopilotSendMessage}
        onResetConversation={handleResetConversation}
        isLoadingAssistants={isLoadingAssistants}
        hasContextPending={!!pendingContextString}
        contextItems={pendingContextItems}
        onRemoveContext={handleRemoveContext}
        files={files || []}
        onFileSelect={handleFileUpload}
        onRemoveFile={handleRemoveFile}
        conversations={conversations}
        archivedConversations={archivedConversations}
        onSelectConversation={handleSelectConversation}
        onLoadConversations={loadConversations}
        conversationsLoading={conversationsLoading}
        onRenameConversation={renameConversation}
        onDeleteConversation={deleteConversation}
        onRestoreConversation={restoreConversation}
        onPermanentDeleteConversation={permanentDeleteConversation}
        onToggleArchive={toggleArchiveExpanded}
        archiveExpanded={archiveExpanded}
        archivedLoading={archivedLoading}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        showOnlyFeatured={showOnlyFeatured}
        hasFeaturedAssistants={hasFeaturedAssistants}
        onToggleFeaturedFilter={toggleFeaturedFilter}
        translations={{
          copilotProfile: t("copilot.copilotProfile"),
          backToSelection: t("copilot.backToSelection"),
          minimize: t("copilot.minimize"),
          maximize: t("copilot.maximize"),
          close: t("copilot.close"),
          contextText: t("copilot.contextText"),
          selectedRegisters: t("copilot.contextPreview.selectedRegisters"),
          assistantSelector: {
            errorInvalidData: t("copilot.assistantSelector.errorInvalidData"),
            errorNoAssistantsAvailable: t("copilot.assistantSelector.errorNoAssistantsAvailable"),
            defaultDescription: t("copilot.assistantSelector.defaultDescription"),
            welcomeMessage: t("copilot.assistantSelector.welcomeMessage"),
            profilesTitle: t("copilot.assistantSelector.profilesTitle"),
            learnMoreText: t("copilot.assistantSelector.learnMoreText"),
            filterPlaceholder: t("copilot.assistantSelector.filterPlaceholder"),
            toggleFeaturedFilter: t("copilot.assistantSelector.toggleFeaturedFilter"),
            loadingAssistants: t("copilot.assistantSelector.loadingAssistants"),
          },
          messageInput: {
            placeholder: t("copilot.messageInput.placeholder"),
            attachFiles: t("copilot.messageInput.attachFiles"),
          },
          messageList: {
            contextRecords: t("copilot.messageList.contextRecords"),
            welcomeMessage: t("copilot.messageList.welcomeMessage"),
            typing: t("copilot.messageList.typing"),
            processing: t("copilot.messageList.processing"),
          },
          conversationList: {
            newConversation: t("copilot.conversationList.newConversation"),
            noConversations: t("copilot.conversationList.noConversations"),
            startNewConversation: t("copilot.conversationList.startNewConversation"),
            loading: t("copilot.conversationList.loading"),
            untitledConversation: t("copilot.conversationList.untitledConversation"),
            searchPlaceholder: "Search conversations",
            archivedTitle: "Archived",
            noArchivedConversations: "No archived conversations",
            renameConversation: "Rename conversation",
            deleteConversation: "Hide conversation",
            restoreConversation: "Restore conversation",
            permanentDeleteConversation: "Delete permanently",
          },
          conversationsButton: t("copilot.conversationsButton"),
          hideConversationsButton: t("copilot.hideConversationsButton"),
        }}
        data-testid="CopilotPopup__120cc9"
      />
    </>
  );
};

export default Navigation;
