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

import { useCallback, useMemo } from "react";
import { useMetadataContext } from "@/hooks/useMetadataContext";
import type { TabSwitchProps } from "@/components/window/types";
import { useCurrentWindowIdentifier } from "@/contexts/CurrentWindowContext";
import { useWindowStore } from "@/stores/windowStore";
import { formatDirtyTitle, isTabDirty } from "@/utils/window/dirtyState";
import { getTabCountKey, useTabCountsStore } from "@/stores/tabCountsStore";
import { formatRecordCount } from "@workspaceui/componentlibrary/src/components/Table/RecordCounters/formatRecordCount";
import { useTranslation } from "@/hooks/useTranslation";

export const TabButton = ({
  tab,
  onClick,
  active,
  onDoubleClick,
  onPrewarm,
  isWindow = false,
  showIcon = false,
  onClose,
  canClose = true,
}: TabSwitchProps) => {
  const { t } = useTranslation();
  const { window } = useMetadataContext();
  // Outside a Window subtree the identifier defaults to "", which is never dirty.
  const windowIdentifier = useCurrentWindowIdentifier();
  const isDirty = useWindowStore((s) => isTabDirty(s.dirtyWindows, windowIdentifier, tab.id));
  const tabCountKey = getTabCountKey(windowIdentifier, tab.id);
  const recordCount = useTabCountsStore((s) => s.counts[tabCountKey]);
  const hasMoreRecords = useTabCountsStore((s) => Boolean(s.partial[tabCountKey]));

  const baseTitle = useMemo(() => {
    if (isWindow) {
      return tab.title || tab.name;
    }

    if (tab.tabLevel === 0) {
      return window?.name;
    }

    return tab.name;
  }, [tab.tabLevel, tab.name, tab.title, window?.name, isWindow]);

  /** Marks the tab whose form or grid holds unsaved changes, like Classic's `* ` prefix. */
  const title = useMemo(() => {
    if (!baseTitle) {
      return baseTitle;
    }
    return formatDirtyTitle(baseTitle, isDirty);
  }, [baseTitle, isDirty]);

  const handleClick = useCallback(() => {
    onClick(tab);
  }, [onClick, tab]);

  const handleDoubleClick = useCallback(() => {
    onDoubleClick(tab);
  }, [onDoubleClick, tab]);

  const handlePrewarm = useCallback(() => {
    onPrewarm?.(tab);
  }, [onPrewarm, tab]);

  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onClose?.(e);
    },
    [onClose]
  );

  const getWindowButtonClass = () => {
    const baseWindowClass = `
      flex items-center gap-2 px-4 py-2 cursor-pointer min-w-[120px] max-w-[200px]
      transition-colors appearance-none w-full text-left
    `;

    if (active) {
      return `${baseWindowClass} bg-(--color-baseline-0) text-(--color-baseline-30)`;
    }

    return `${baseWindowClass} bg-gray-100 hover:bg-gray-50 text-gray-600`;
  };

  const getTabButtonClass = () => {
    const baseTabClass = `
      px-2 py-1 w-auto min-w-max flex-shrink-0 border-b-2 font-semibold
      transition-colors appearance-none whitespace-nowrap
      hover:text-(--color-neutral-90) hover:border-b-(--color-neutral-90)
    `;

    if (tab.tabLevel === 0) {
      return `${baseTabClass} text-xl mb-2`;
    }

    // Child tabs follow the Design Kit "Solapa": 36px tall, 12px top radius, 2px bottom border when active. The strip stretches them to its full height, so the
    // active underline sits on the strip's bottom edge and cannot be clipped.
    const childClass =
      "flex h-9 self-end items-center gap-1 px-1 rounded-t-xl w-auto min-w-max flex-shrink-0 border-b-2 text-sm transition-colors appearance-none whitespace-nowrap";
    if (active) {
      return `${childClass} border-(--ui-tab-active-line) font-semibold text-(--ui-text)`;
    }

    return `${childClass} border-transparent font-medium text-(--ui-text-soft) hover:bg-(--ui-hover) hover:text-(--ui-text)`;
  };

  // Extract close button styling logic
  const getCloseButtonClass = () => {
    const baseCloseClass = `
      w-4 h-4 flex-shrink-0 rounded-full flex items-center justify-center
      hover:bg-gray-200 transition-colors
    `;

    if (active) {
      return `${baseCloseClass} opacity-70 hover:opacity-100`;
    }

    return `${baseCloseClass} opacity-50 hover:opacity-70`;
  };

  const baseClass = isWindow ? getWindowButtonClass() : getTabButtonClass();

  if (isWindow) {
    return (
      <div className="flex items-center w-full gap-2">
        <button
          type="button"
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
          title={title}
          aria-label={title}
          className={baseClass}>
          {showIcon && <div className="w-4 h-4 flex-shrink-0">🏠</div>}
          <span className="flex-1 truncate text-sm" title={title}>
            {title}
          </span>
        </button>
        {canClose && onClose && (
          <button
            type="button"
            className={getCloseButtonClass()}
            onClick={handleClose}
            title={t("primaryTabs.closeWindow")}>
            ✕
          </button>
        )}
      </div>
    );
  }

  if (!title) return null;

  return (
    <button
      type="button"
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onPointerEnter={handlePrewarm}
      onFocus={handlePrewarm}
      title={title}
      aria-label={title}
      className={baseClass}>
      {tab.tabLevel > 0 ? (
        <ChildTabLabel
          tabId={tab.id}
          title={title}
          count={recordCount}
          hasMoreRecords={hasMoreRecords}
          data-testid="ChildTabLabel__48772b"
        />
      ) : (
        title
      )}
    </button>
  );
};

/**
 * Label of a child tab: its title and its record count (ETP-6431). The tab always keeps room for a count of two
 * digits, so the tab strip does not move when the count arrives. Until the count is known the title is centered in
 * the tab; once it is known the title slides aside and the count stays shown right after it.
 */
export const CHILD_TAB_LABEL_CLASSES = "inline-flex items-center pr-7";
const TITLE_CLASSES = "relative transition-transform duration-150 motion-reduce:transition-none";
const TITLE_CENTERED_CLASSES = "translate-x-3.5";
export const TAB_COUNT_BADGE_CLASSES =
  "absolute left-full top-1/2 ml-1 -translate-y-1/2 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--ui-hover) px-1.5 text-[11px] font-medium leading-4 tabular-nums text-(--ui-text-soft)";

/** Classes of the title: centered in the tab until its count is known. */
export function getChildTabTitleClasses(hasCount: boolean): string {
  if (hasCount) {
    return TITLE_CLASSES;
  }
  return `${TITLE_CLASSES} ${TITLE_CENTERED_CLASSES}`;
}

interface ChildTabLabelProps {
  tabId: string;
  title: string;
  /** Records of the tab; undefined while it is unknown (tab not loaded yet, loading, or several parents selected). */
  count?: number;
  hasMoreRecords: boolean;
}

const ChildTabLabel = ({ tabId, title, count, hasMoreRecords }: ChildTabLabelProps) => (
  <span className={CHILD_TAB_LABEL_CLASSES}>
    <span className={getChildTabTitleClasses(count !== undefined)}>
      {title}
      {count !== undefined && (
        <span className={TAB_COUNT_BADGE_CLASSES} data-testid={`TabButton__count_${tabId}`}>
          {formatRecordCount(count, hasMoreRecords)}
        </span>
      )}
    </span>
  </span>
);

export default TabButton;
