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
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import IconButton from "@workspaceui/componentlibrary/src/components/IconButton";
import HomeIcon from "@workspaceui/componentlibrary/src/assets/icons/home.svg";
import ChevronRightIcon from "@workspaceui/componentlibrary/src/assets/icons/chevron-right.svg";
import ChevronLeftIcon from "@workspaceui/componentlibrary/src/assets/icons/chevron-left.svg";
import ChevronsRightIcon from "@workspaceui/componentlibrary/src/assets/icons/chevrons-right.svg";
import WindowTab from "@/components/NavigationTabs/WindowTab";
import ExternalLinkIcon from "@workspaceui/componentlibrary/src/assets/icons/external-link.svg";
import MenuTabs from "@/components/NavigationTabs/MenuTabs";
import { useTabs } from "@/contexts/tabs";
import { useTranslation } from "@/hooks/useTranslation";
import { useWindowStore } from "@/stores/windowStore";
import type { WindowState } from "@/utils/window/constants";
import { useMetadataContext } from "@/hooks/useMetadataContext";
import { isWindowDirty } from "@/utils/window/dirtyState";
import { getTitleForWindow } from "@/utils/window/windowTitle";
import { useSaveDirtyWindow } from "@/hooks/useSaveDirtyWindow";
import { useWindowTabShortcuts } from "@/hooks/navigation/useWindowTabShortcuts";
import SaveDiscardCancelModal from "@/components/UnsavedChanges/SaveDiscardCancelModal";
import { WORKSPACE_EDGE_PADDING_CLASS } from "@/utils/workspaceEdge";

/** In-app tabs of External menu entries show the external-link icon; windows keep the default one. */
const getIconForWindow = (window: WindowState) => {
  if (!window.externalUrl) return undefined;
  return <ExternalLinkIcon className="fill-(--ui-text)" data-testid={`ExternalLinkIcon__${window.windowIdentifier}`} />;
};

export default function WindowTabs() {
  const { t } = useTranslation();
  const windowsObj = useWindowStore((s) => s.windows);
  const windows = useMemo(() => Object.values(windowsObj), [windowsObj]);
  const activeWindow = useMemo(() => windows.find((w) => w.isActive) ?? null, [windows]);
  const isHomeRoute = !activeWindow;
  const cleanupWindow = useWindowStore((s) => s.cleanupWindow);
  const setWindowActive = useWindowStore((s) => s.setWindowActive);
  const setAllWindowsInactive = useWindowStore((s) => s.setAllWindowsInactive);
  const dirtyWindows = useWindowStore((s) => s.dirtyWindows);
  const { windowsData } = useMetadataContext();

  const {
    containerRef,
    windowsContainerRef,
    tabRefs,
    showLeftScrollButton,
    showRightScrollButton,
    showRightMenuButton,
    handleScrollLeft,
    handleScrollRight,
  } = useTabs();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [closingWindowIds, setClosingWindowIds] = useState<Set<string>>(new Set());
  const [pendingCloseWindow, setPendingCloseWindow] = useState<WindowState | null>(null);
  const [isSavingBeforeClose, setIsSavingBeforeClose] = useState(false);
  const { saveWindow } = useSaveDirtyWindow();

  const handleTabMenuOpen = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  }, []);

  const handleTabMenuClose = useCallback(() => {
    setAnchorEl(null);
  }, []);

  const handleSelectWindow = useCallback(
    (windowIdentifier: string) => {
      setWindowActive({ windowIdentifier });
    },
    [setWindowActive]
  );

  /** A window picked in the list of open windows becomes active, and the list closes. */
  const handleMenuSelectWindow = useCallback(
    (windowIdentifier: string) => {
      handleSelectWindow(windowIdentifier);
      handleTabMenuClose();
    },
    [handleSelectWindow, handleTabMenuClose]
  );

  const handleCloseWindow = useCallback(
    (window: WindowState) => {
      if (isWindowDirty(dirtyWindows, window.windowIdentifier)) {
        setPendingCloseWindow(window);
        return;
      }
      // Clean window — close immediately
      setClosingWindowIds((prev) => new Set(prev).add(window.windowIdentifier));
      cleanupWindow(window.windowIdentifier);
    },
    [cleanupWindow, dirtyWindows]
  );

  /** Closes the window awaiting confirmation, dropping whatever it still had unsaved. */
  const handleConfirmClose = useCallback(() => {
    if (pendingCloseWindow) {
      setClosingWindowIds((prev) => new Set(prev).add(pendingCloseWindow.windowIdentifier));
      cleanupWindow(pendingCloseWindow.windowIdentifier);
      setPendingCloseWindow(null);
    }
  }, [pendingCloseWindow, cleanupWindow]);

  /**
   * Saves the window before closing it. A failed save keeps the window open and the prompt
   * on screen: the form shows its own error once the user looks at it.
   */
  const handleSaveAndClose = useCallback(async () => {
    if (!pendingCloseWindow) {
      return;
    }
    setIsSavingBeforeClose(true);
    try {
      const succeeded = await saveWindow(pendingCloseWindow.windowIdentifier);
      if (!succeeded) {
        toast.error(`${t("unsavedChanges.saveFailed")} ${getTitleForWindow(pendingCloseWindow, windowsData)}`);
        return;
      }
      handleConfirmClose();
    } finally {
      setIsSavingBeforeClose(false);
    }
  }, [pendingCloseWindow, saveWindow, handleConfirmClose, t, windowsData]);

  const handleCancelClose = useCallback(() => {
    setPendingCloseWindow(null);
  }, []);

  const visibleWindows = useMemo(
    () => windows.filter((w) => !closingWindowIds.has(w.windowIdentifier)),
    [windows, closingWindowIds]
  );

  useWindowTabShortcuts({
    windows: visibleWindows,
    onSelectWindow: handleSelectWindow,
    onCloseWindow: handleCloseWindow,
    onSelectWorkspace: setAllWindowsInactive,
    // While the close prompt is open its own buttons decide; shortcuts would act behind it.
    enabled: !pendingCloseWindow,
  });

  // Clear any optimistic closing ids that no longer exist in windows
  useEffect(() => {
    setClosingWindowIds((prev) => {
      const next = new Set<string>();
      for (const id of prev) {
        if (windows.some((w) => w.windowIdentifier === id)) next.add(id);
      }
      return next;
    });
  }, [windows]);

  return (
    <div
      className={`flex items-center bg-(--ui-tabbar-bg) rounded-none overflow-hidden pr-3 ${WORKSPACE_EDGE_PADDING_CLASS} h-11 min-h-11 w-full`}
      ref={containerRef}>
      <div className="flex items-center h-8">
        <IconButton
          onClick={setAllWindowsInactive}
          className={`w-8 h-8 text-[1.5rem] bg-(--color-baseline-0) hover:bg-(--color-etendo-main) hover:text-(--color-etendo-contrast-text) ${isHomeRoute ? "bg-(--color-etendo-main) text-(--color-etendo-contrast-text)" : ""}`}
          tooltip={t("primaryTabs.dashboard")}
          aria-label={t("primaryTabs.dashboard")}
          data-testid="IconButton__c8117d">
          <HomeIcon className="h-[1.125rem] w-[1.125rem]" data-testid="HomeIcon__c8117d" />
        </IconButton>
      </div>
      {showLeftScrollButton && (
        <IconButton
          onClick={handleScrollLeft}
          className="max-h-7 bg-transparent w-auto h-full rounded-full p-2 text-sm hover:bg-[var(--color-transparent-neutral-5)] hover:text-(--color-baseline-80)"
          data-testid="IconButton__c8117d">
          <ChevronLeftIcon className="h-[1rem] w-[1rem]" data-testid="ChevronLeftIcon__c8117d" />
        </IconButton>
      )}
      <div
        className="w-full flex items-center gap-1 px-2 overflow-x-auto overflow-y-hidden scroll-smooth hide-scrollbar h-9"
        ref={windowsContainerRef}>
        {visibleWindows.map((window, index) => {
          const title = getTitleForWindow(window, windowsData);
          const isActive = window.isActive;

          return (
            <div
              key={window.windowIdentifier}
              className="flex items-center h-9"
              ref={(el) => {
                tabRefs.current[window.windowIdentifier] = el;
              }}>
              <WindowTab
                title={title}
                icon={getIconForWindow(window)}
                isActive={isActive}
                isDirty={isWindowDirty(dirtyWindows, window.windowIdentifier)}
                onActivate={() => {
                  handleSelectWindow(window.windowIdentifier);
                }}
                onClose={() => {
                  handleCloseWindow(window);
                }}
                data-testid="WindowTab__c8117d"
              />
            </div>
          );
        })}
      </div>
      {showRightScrollButton && (
        <IconButton
          onClick={handleScrollRight}
          className="max-h-7 bg-transparent w-auto h-full rounded-full p-2 text-sm hover:bg-[var(--color-transparent-neutral-5)] hover:text-(--color-baseline-80)"
          data-testid="IconButton__c8117d">
          <ChevronRightIcon className="h-[1rem] w-[1rem]" data-testid="ChevronRightIcon__c8117d" />
        </IconButton>
      )}
      {showRightMenuButton && (
        <IconButton
          onClick={handleTabMenuOpen}
          containerClassName="h-8 w-8 flex justify-center items-center"
          className="h-8 w-8 bg-white rounded-full p-1.5 text-sm"
          tooltip={t("primaryTabs.showTabs")}
          tooltipPosition="left"
          data-testid="IconButton__c8117d">
          <ChevronsRightIcon className="h-[1.125rem] w-[1.125rem]" data-testid="ChevronsRightIcon__c8117d" />
        </IconButton>
      )}
      <MenuTabs
        anchorEl={anchorEl}
        onClose={handleTabMenuClose}
        onSelect={handleMenuSelectWindow}
        data-testid="MenuTabs__c8117d"
      />
      <SaveDiscardCancelModal
        open={pendingCloseWindow !== null}
        title={t("unsavedChanges.closeWindowTitle")}
        message={t("common.unsavedChangesCloseMessage")}
        saveLabel={t("unsavedChanges.saveChanges")}
        discardLabel={t("unsavedChanges.closeWindow")}
        isSaving={isSavingBeforeClose}
        onSave={handleSaveAndClose}
        onDiscard={handleConfirmClose}
        onCancel={handleCancelClose}
        data-testid="SaveDiscardCancelModal__windowClose"
      />
    </div>
  );
}
