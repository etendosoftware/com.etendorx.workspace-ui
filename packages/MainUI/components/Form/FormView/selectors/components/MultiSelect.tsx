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

import {
  handleKeyboardActivation,
  useInfiniteScroll,
  useKeyboardNavigation,
  useClickOutside,
  useOpenDropdownEffect,
  type Option,
} from "@/utils/selectorUtils";
import { Checkbox, styled } from "@mui/material";
import Tooltip from "@workspaceui/componentlibrary/src/components/Tooltip";
import { memo, useCallback, useMemo, useRef, useState, useEffect } from "react";

import ChevronDown from "../../../../../../ComponentLibrary/src/assets/icons/chevron-down.svg";
import CloseIcon from "../../../../../../ComponentLibrary/src/assets/icons/x.svg";
import { useTranslation } from "@/hooks/useTranslation";
import { DropdownPortal } from "./DropdownPortal";
import SearchInput from "./Select/SearchInput";
import { useDebouncedCallback } from "../../../../Table/utils/performanceOptimizations";
import { NOT_TABBABLE } from "@/utils/form/focus";
import { getMinCharsHint, isBelowSearchThreshold } from "@/utils/selectorUtils";

const CustomCheckbox = styled(Checkbox)(({ theme }) => ({
  padding: 0,
  marginRight: "0.625rem",
  "&.Mui-checked": {
    color: theme.palette.dynamicColor?.main,
  },
}));

const FOCUS_STYLES = "focus:outline-none focus:ring-2 focus:ring-dynamic-light";
const BASE_TRANSITION = "transition-colors outline-none";
const LIST_ITEM_BASE = "px-4 py-2 text-sm";
const TEXT_MUTED = "text-baseline-60";
const ICON_SIZE = "w-5 h-5";
const HOVER_TEXT_COLOR = "hover:text-baseline-80";

interface MultiSelectOption extends Option {}
interface MultiSelectProps {
  options: MultiSelectOption[];
  selectedValues: string[];
  onSelectionChange: (selectedIds: string[]) => void;
  onSearch?: (term: string) => void;
  onFocus?: () => void;
  onLoadMore?: () => void;
  loading?: boolean;
  hasMore?: boolean;
  placeholder?: string;
  maxHeight?: number;
  enableTextFilterLogic?: boolean;
  isReadOnly?: boolean;
  /** Minimum typed characters before `onSearch` queries; 0 (default) means no minimum. */
  minSearchChars?: number;
}

const OptionItem = memo(
  ({
    id,
    label,
    isSelected,
    isHighlighted,
    onSelect,
    onToggle,
  }: {
    id: string;
    label: string;
    isSelected: boolean;
    isHighlighted: boolean;
    onSelect: (id: string) => void;
    onToggle: (id: string) => void;
  }) => (
    <li
      aria-selected={isSelected}
      onClick={() => onSelect(id)}
      onKeyDown={(e) => handleKeyboardActivation(e, () => onSelect(id))}
      className={`${LIST_ITEM_BASE} cursor-pointer flex items-center ${FOCUS_STYLES} 
        ${isHighlighted ? "bg-baseline-10 dark:bg-(--ui-chip-hover)" : ""} 
        ${isSelected ? "bg-baseline-10 dark:bg-(--ui-chip-hover) font-medium" : ""} hover:bg-baseline-10 dark:hover:bg-(--ui-chip-hover)`}>
      <CustomCheckbox
        size="small"
        checked={isSelected}
        onClick={(e) => {
          e.stopPropagation();
          onToggle(id);
        }}
        className="mr-2"
        disableRipple
        data-testid="CustomCheckbox__cb81f7"
      />
      <Tooltip title={label} onlyWhenTruncated containerClassName="min-w-0" data-testid="Tooltip__option">
        <span className={`block truncate ${isSelected ? "text-dynamic-dark" : "text-baseline-90"}`}>{label}</span>
      </Tooltip>
    </li>
  )
);
OptionItem.displayName = "OptionItem";

const MultiSelect = memo(function MultiSelectCmp({
  options,
  selectedValues,
  onSelectionChange,
  onSearch,
  onFocus,
  onLoadMore,
  loading = false,
  hasMore = true,
  placeholder: placeholderProp,
  maxHeight = 240,
  enableTextFilterLogic = false,
  isReadOnly = false,
  minSearchChars = 0,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const placeholder = placeholderProp ?? t("common.selectOptions");
  const [searchTerm, setSearchTerm] = useState("");
  const [isDebouncing, setIsDebouncing] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [isFetchingInitial, setIsFetchingInitial] = useState(false);

  const minCharsHint = getMinCharsHint(t, minSearchChars);
  const isBelowThreshold = isBelowSearchThreshold(searchTerm, minSearchChars);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);

  const handleOnSearch = useCallback(
    (term: string) => {
      onSearch?.(term);
      setIsDebouncing(false);
    },
    [onSearch]
  );

  // Debounce the search callback
  const debouncedSearch = useDebouncedCallback(handleOnSearch, 500);

  // Filtrado
  const filteredOptions = useMemo(() => {
    let termToFilter = searchTerm;
    if (enableTextFilterLogic) {
      // Extract the last part of the logical expression
      const parts = searchTerm.split(/ OR | or /);
      const lastPart = parts[parts.length - 1] || "";

      // If the last part starts with ==, do not filter the dropdown
      if (lastPart.trim().startsWith("==")) {
        return options;
      }

      // Remove '==' prefix if present (though the above check handles the == case,
      // we might want to support filtering if they type "==SomeText" but usually == implies exact match selection)
      // Based on requirement: "si se pone por ejemplo ==ETMETA_Cancel no deberia filtrar por a lista dentro del selector"
      // So if it starts with ==, we show all options.

      termToFilter = lastPart.trim();
    }
    return options.filter((o) => o.label.toLowerCase().includes(termToFilter.toLowerCase()));
  }, [options, searchTerm, enableTextFilterLogic]);

  const selectedLabels = useMemo(
    () => options.filter((o) => selectedValues.includes(o.id)).map((o) => o.label),
    [options, selectedValues]
  );

  const displayText = useMemo(() => {
    if (!selectedLabels.length) return placeholder;
    if (selectedLabels.length === 1) return selectedLabels[0];
    return `${selectedLabels.length} selected`;
  }, [selectedLabels, placeholder]);

  const handleToggle = useCallback(
    (id: string) => {
      const newSelection = selectedValues.includes(id)
        ? selectedValues.filter((v) => v !== id)
        : [...selectedValues, id];
      onSelectionChange(newSelection);
    },
    [selectedValues, onSelectionChange]
  );

  const handleSingleSelect = useCallback(
    (id: string) => {
      onSelectionChange([id]);
      setIsOpen(false);
      setHighlightedIndex(-1);
      setSearchTerm("");
    },
    [onSelectionChange]
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelectionChange([]);
      // Close dropdown when clearing selection
      setIsOpen(false);
      setSearchTerm("");
      if (enableTextFilterLogic) {
        debouncedSearch("");
      }
    },
    [onSelectionChange, enableTextFilterLogic, debouncedSearch]
  );

  const handleClick = useCallback(() => {
    if (isReadOnly) return;
    setIsOpen((prev) => {
      if (!prev) {
        setIsFetchingInitial(true);
        onFocus?.();
      }
      return !prev;
    });
  }, [onFocus, isReadOnly]);

  const handleKeyDown = useKeyboardNavigation(
    filteredOptions,
    highlightedIndex,
    setHighlightedIndex,
    (o) => handleSingleSelect(o.id),
    () => {
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  );

  const clickOutsideRefs = useMemo(() => [portalRef], [portalRef]);
  useClickOutside(
    wrapperRef as React.RefObject<HTMLDivElement>,
    () => setIsOpen(false),
    clickOutsideRefs as React.RefObject<HTMLElement>[]
  );

  const handleSetSearchTerm = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const term = e.target.value;
      setSearchTerm(term);
      if (onSearch) {
        setIsDebouncing(true);
      }
      debouncedSearch(term);
    },
    [debouncedSearch, onSearch]
  );

  const handleScroll = useInfiniteScroll(listRef as React.RefObject<HTMLUListElement>, loading, hasMore, onLoadMore);

  // Actualizar opciones cuando llegan props
  useEffect(() => {
    if (options.length > 0 && !loading && isFetchingInitial) {
      setIsFetchingInitial(false);
    }
  }, [options, loading, isFetchingInitial]);

  useOpenDropdownEffect(
    isOpen,
    setSearchTerm,
    setHighlightedIndex,
    searchInputRef as React.RefObject<HTMLInputElement>
  );

  const handleSearchBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      const relatedTarget = e.relatedTarget as Element | null;
      if (wrapperRef.current?.contains(relatedTarget)) {
        return;
      }
      setTimeout(() => {
        const activeElement = document.activeElement;
        // Ideally we would check dropdown ID like Select.tsx but useClickOutside handles most cases.
        // We add this for Tab navigation out of the input.
        const isInPortal = portalRef.current?.contains(activeElement);
        const isInWrapper = wrapperRef.current?.contains(activeElement);
        if (!isInPortal && !isInWrapper) {
          setIsOpen(false);
        }
      }, 150);
    },
    [portalRef]
  );

  const showSkeleton = isFetchingInitial && loading;
  const showLoading = loading || isDebouncing;

  const SKELETON_IDS = ["skeleton-item-1", "skeleton-item-2", "skeleton-item-3"];

  const renderedOptions = useMemo(() => {
    if (showSkeleton) {
      return SKELETON_IDS.map((id, index) => (
        <li key={id} className={`${LIST_ITEM_BASE} pointer-events-none`}>
          <div className="flex items-center gap-3 py-1">
            <div className="h-4 w-4 bg-gray-200 rounded animate-pulse" />
            <div className="h-4 bg-gray-200 rounded animate-pulse" style={{ width: `${60 + index * 10}%` }} />
          </div>
        </li>
      ));
    }

    if (isBelowThreshold) {
      return <li className={`${LIST_ITEM_BASE} ${TEXT_MUTED}`}>{minCharsHint}</li>;
    }

    if (filteredOptions.length > 0) {
      return filteredOptions.map((option, index) => (
        <OptionItem
          key={option.id}
          id={option.id}
          label={option.label}
          isSelected={selectedValues.includes(option.id)}
          isHighlighted={highlightedIndex === index}
          onSelect={handleSingleSelect}
          onToggle={handleToggle}
          data-testid="OptionItem__cb81f7"
        />
      ));
    }

    if (!showLoading) {
      return <li className={`${LIST_ITEM_BASE} ${TEXT_MUTED}`}>{t("multiselect.noOptionsFound")}</li>;
    }

    return null;
  }, [
    filteredOptions,
    highlightedIndex,
    selectedValues,
    handleSingleSelect,
    handleToggle,
    showSkeleton,
    showLoading,
    isBelowThreshold,
    minCharsHint,
    t,
  ]);

  let openStyles = "";
  if (isOpen) {
    openStyles = enableTextFilterLogic
      ? "rounded-md border border-(--ui-text-muted)!"
      : "rounded border-b-0 border-dynamic-main ring-2 ring-dynamic-light";
  }

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full font-['Inter'] ${isReadOnly ? "pointer-events-none" : ""}`}
      tabIndex={NOT_TABBABLE}>
      <div
        onClick={handleClick}
        className={`w-full flex items-center justify-between py-2 h-10 border-b border-baseline-10 hover:border-baseline-100 ${FOCUS_STYLES} 
          ${openStyles} 
          text-baseline-20 cursor-pointer hover:border-baseline-60 ${BASE_TRANSITION}`}>
        {enableTextFilterLogic && selectedLabels.length > 0 ? (
          // Table filters show the selection as a removable chip, like the column filter design.
          <div className="flex min-w-0 max-w-[calc(100%-40px)] items-center gap-1" data-testid="MultiSelect__chips">
            <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-(--ui-chip-bg) px-2 py-0.5 text-xs font-medium text-(--ui-text)">
              <Tooltip
                title={selectedLabels[0]}
                onlyWhenTruncated
                containerClassName="min-w-0"
                data-testid="Tooltip__chip">
                <span className="block truncate">{selectedLabels[0]}</span>
              </Tooltip>
              {!isReadOnly && (
                <button
                  type="button"
                  aria-label={t("common.remove")}
                  tabIndex={NOT_TABBABLE}
                  onClick={(e) => {
                    e.stopPropagation();
                    const firstSelected = options.find((o) => selectedValues.includes(o.id));
                    if (firstSelected) handleToggle(firstSelected.id);
                  }}
                  className={`shrink-0 ${TEXT_MUTED} ${HOVER_TEXT_COLOR}`}>
                  <CloseIcon className="h-3 w-3" data-testid="CloseIcon__chip" />
                </button>
              )}
            </span>
            {selectedLabels.length > 1 && (
              <span className={`shrink-0 text-xs ${TEXT_MUTED}`}>{`+${selectedLabels.length - 1}`}</span>
            )}
          </div>
        ) : (
          <div
            className={`w-full text-sm truncate max-w-[calc(100%-40px)] ${
              selectedLabels.length
                ? "text-baseline-90 font-medium placeholder-baseline-90"
                : "text-slate-400 font-medium placeholder-slate-400"
            }`}>
            {displayText}
          </div>
        )}
        <div className="flex items-center flex-shrink-0 ml-2">
          {selectedLabels.length > 0 && !isReadOnly && (
            <button
              type="button"
              onClick={handleClear}
              tabIndex={NOT_TABBABLE}
              className={`mr-1 ${TEXT_MUTED} ${HOVER_TEXT_COLOR} rounded`}>
              <CloseIcon className="w-4 h-4" data-testid="CloseIcon__cb81f7" />
            </button>
          )}
          {!isReadOnly && (
            <ChevronDown
              fill="currentColor"
              className={`${ICON_SIZE} ${TEXT_MUTED} transition-transform ${isOpen ? "rotate-180" : ""}`}
              data-testid="ChevronDown__cb81f7"
            />
          )}
        </div>
      </div>
      <DropdownPortal
        isOpen={isOpen}
        triggerRef={wrapperRef as React.RefObject<HTMLElement>}
        portalRef={portalRef as React.RefObject<HTMLDivElement>}
        // Table filters: the panel matches its column instead of sticking out of it.
        minWidth={enableTextFilterLogic ? 0 : 256}
        data-testid="DropdownPortal__cb81f7">
        <SearchInput
          searchTerm={searchTerm}
          searchInputRef={searchInputRef as React.RefObject<HTMLInputElement>}
          handleSetSearchTerm={handleSetSearchTerm}
          handleKeyDown={handleKeyDown}
          handleSearchBlur={handleSearchBlur}
          handleFocus={() => {}}
          placeholder={minCharsHint || undefined}
          data-testid="SearchInput__cb81f7"
        />
        <ul
          ref={listRef}
          className="overflow-y-auto focus:outline-none mt-1"
          style={{ maxHeight: `${maxHeight}px` }}
          onScroll={handleScroll}>
          {renderedOptions}
          {showLoading && !showSkeleton && (
            <li className={`${LIST_ITEM_BASE} ${TEXT_MUTED} text-center`}>{t("multiselect.loadingOptions")}</li>
          )}
        </ul>
      </DropdownPortal>
    </div>
  );
});

export { MultiSelect };
export type { MultiSelectProps, MultiSelectOption };
