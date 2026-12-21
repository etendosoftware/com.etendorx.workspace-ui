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
 * ************************************************************************/

// @data-testid-ignore
"use client";
import React, { useCallback, useEffect, useRef } from "react";
import ChevronDown from "../../../assets/icons/chevron-down.svg";
import type { MenuTitleProps } from "../types";
import { MENU_ICON_SLOT_OPEN_CLASS, getMenuRowIndentStyle } from "../spacing";
import { DEFAULT_B64, EXTERNAL_LINK_B64, PROCESS_B64, REPORT_B64, SUMMARY_B64 } from "./constants";
import { useFavoritesDrawer } from "../FavoritesDrawerContext";
import { useDrawerHighlight } from "../DrawerHighlightContext";
import { isOpenableMenuItem, MENU_ITEM_ID_ATTRIBUTE } from "../../../utils/drawerUtils";
import Tooltip from "../../Tooltip";

/**
 * Entry the keyboard navigation is currently on. It looks like a hovered entry, so the open window keeps the
 * only "selected" style of the sidebar.
 */
const MENU_ITEM_HIGHLIGHT_CLASSES = "bg-(--ui-hover) text-(--ui-text)";

function getIconSrc(item: { icon?: string | null; type?: string }): string {
  if (item.icon) return `data:image/svg+xml;base64,${item.icon}`;
  switch (item.type) {
    case "Report":
      return `data:image/svg+xml;base64,${REPORT_B64}`;
    case "ProcessDefinition":
    case "ProcessManual":
      return `data:image/svg+xml;base64,${PROCESS_B64}`;
    case "Summary":
      return `data:image/svg+xml;base64,${SUMMARY_B64}`;
    case "External":
      return `data:image/svg+xml;base64,${EXTERNAL_LINK_B64}`;
    default:
      return `data:image/svg+xml;base64,${DEFAULT_B64}`;
  }
}

/** Shape of an expanded entry: the same rounded box and 8px inner padding at every level (see spacing.ts). */
export const MENU_ROW_SHAPE_CLASSES = "rounded-lg px-2 py-0.5";

export function getMenuButtonClassName(open?: boolean, selected?: boolean, isParentActive?: boolean): string {
  const base = "relative flex items-center transition-colors duration-200 cursor-pointer";
  if (open) {
    // Levels indent only on the left (inline padding by depth); every box keeps the sidebar gutter on both sides.
    const shape = MENU_ROW_SHAPE_CLASSES;
    let state = "text-(--ui-text-soft) hover:bg-(--ui-hover) hover:text-(--ui-text)";
    if (selected) state = "bg-(--ui-selected-bg) text-(--ui-text) font-medium";
    else if (isParentActive) state = "text-(--ui-text) font-medium hover:bg-(--ui-hover)";
    return `${base} text-xl justify-between gap-2 w-full ${shape} ${state}`;
  }
  const rail = selected || isParentActive ? "bg-(--ui-selected-bg)" : "hover:bg-(--ui-hover)";
  return `${base} p-2.5 rounded-full ${rail}`;
}

/** Star of a window that is not a favorite: 3:1 or more on the sidebar in both themes (slate-400 was 2.4:1 in dark). */
const FAVORITE_STAR_IDLE_CLASS = "text-(--color-transparent-neutral-60)";

const StarIcon = ({ filled }: { filled: boolean }) => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

export const MenuTitle: React.FC<MenuTitleProps> = React.memo(
  ({ item, onClick, selected, expanded, open, popperOpen, isParentActive, isExpandable, depth = 0 }) => {
    const favoritesCtx = useFavoritesDrawer();
    const isFav = !!(favoritesCtx && item.windowId && favoritesCtx.isFavorite(item.windowId));
    const highlightCtx = useDrawerHighlight();
    const titleRef = useRef<HTMLDivElement>(null);

    // An entry takes part in the keyboard navigation when clicking it does something:
    // a folder that can be expanded, or a leaf that can be opened. During a search
    // `isExpandable` is already false, so folders drop out on their own — they can
    // neither be collapsed nor opened while the results are being shown.
    const canToggle = Boolean(isExpandable && item.children?.length);
    const isNavigable = canToggle || isOpenableMenuItem(item);
    const isHighlighted = Boolean(isNavigable && highlightCtx && highlightCtx.highlightedItemId === item.id);
    const highlightClasses = isHighlighted && !selected ? MENU_ITEM_HIGHLIGHT_CLASSES : "";

    useEffect(() => {
      if (!isHighlighted) return;
      titleRef.current?.scrollIntoView?.({ block: "nearest" });
    }, [isHighlighted]);

    const handleFavoriteClick = useCallback(
      (e: React.MouseEvent | React.KeyboardEvent) => {
        if ("key" in e && e.key !== "Enter" && e.key !== " ") {
          return;
        }
        e.stopPropagation();
        e.preventDefault();
        favoritesCtx?.toggle(item);
      },
      [favoritesCtx, item]
    );

    const handleTitleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onClick(e);
        }
      },
      [onClick]
    );

    return (
      <div
        ref={titleRef}
        data-testid={`MenuTitle__${item.id ?? (item.name ? item.name.replace(/\s+/g, "-").toLowerCase() : "menu-title")}`}
        {...(isNavigable ? { [MENU_ITEM_ID_ATTRIBUTE]: item.id } : {})}
        data-highlighted={isHighlighted || undefined}
        aria-current={isHighlighted || undefined}
        role="button"
        tabIndex={0}
        // The entry that opens or closes a folder says whether it is open; when the menu is closed only the icon
        // shows, so the name goes in the label (ETP-6304)
        aria-expanded={canToggle ? expanded : undefined}
        aria-label={open ? undefined : item.name}
        onClick={onClick}
        onKeyDown={handleTitleKeyDown}
        className={`${getMenuButtonClassName(open, selected, isParentActive)} ${highlightClasses}`.trim()}
        style={open ? getMenuRowIndentStyle(depth) : undefined}>
        <div className={`flex items-center ${open ? "overflow-hidden" : ""}`}>
          <div
            className={`${open ? MENU_ICON_SLOT_OPEN_CLASS : "w-full h-full"} shrink-0 flex justify-center items-center`}>
            <span className="text-base">
              <img
                alt=""
                src={getIconSrc(item)}
                className="filter-[brightness(0)] dark:filter-[brightness(0)_invert(1)] opacity-70 w-5 h-5"
              />
            </span>
          </div>
          {open && (
            <div className="relative group flex items-center py-1.5 flex-1 min-w-0">
              {/* A long name is cut by an ellipsis: the tooltip shows it whole, only when it is cut */}
              <Tooltip title={item.name} position="right" onlyWhenTruncated containerClassName="flex-1 min-w-0">
                <span className="block ml-2 font-normal text-sm whitespace-nowrap overflow-hidden text-ellipsis">
                  {item.name}
                </span>
              </Tooltip>
              {favoritesCtx && item.windowId && (
                <span
                  onClick={handleFavoriteClick}
                  onKeyDown={handleFavoriteClick}
                  className={`shrink-0 ml-1 p-0.5 rounded transition-all ${
                    isFav
                      ? "text-yellow-400 opacity-100"
                      : `${FAVORITE_STAR_IDLE_CLASS} opacity-0 group-hover:opacity-100 hover:text-yellow-400`
                  }`}
                  title={
                    isFav
                      ? (favoritesCtx?.removeLabel ?? "Remove from favorites")
                      : (favoritesCtx?.addLabel ?? "Add to favorites")
                  }>
                  <StarIcon filled={isFav} />
                </span>
              )}
            </div>
          )}
        </div>
        {open && item.children && !popperOpen && (
          <div
            className={`shrink-0 transition-transform duration-300 flex justify-center ${expanded ? "rotate-180" : ""}`}>
            <ChevronDown />
          </div>
        )}
      </div>
    );
  }
);

MenuTitle.displayName = "MenuTitle";
export default MenuTitle;
