import { formatMessage } from "./formatMessage";
import { useCallback, useEffect, useState, type RefObject } from "react";
import useDebounce from "@/hooks/useDebounce";
import { AD_LIST_DATASOURCE, COMBO_TABLE_DATASOURCE } from "@/hooks/datasource/constants";

export interface Option {
  id: string;
  label: string;
  data?: unknown;
}
export const useKeyboardNavigation = <T extends Element = Element>(
  filteredOptions: Option[],
  highlightedIndex: number,
  setHighlightedIndex: (index: number | ((prev: number) => number)) => void,
  onSelect: (option: Option) => void,
  onClose: () => void,
  /**
   * Optional Tab handler. A dropdown renders in a portal on `document.body`, so
   * without it Tab would take the focus out of the surrounding form. Consumers
   * that do not pass it keep the browser's default behaviour.
   */
  onTab?: (e: React.KeyboardEvent<T>, highlightedOption?: Option) => void
) => {
  return useCallback(
    (e: React.KeyboardEvent<T>) => {
      if (e.key === "Tab" && onTab) {
        onTab(e, filteredOptions[highlightedIndex]);
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
      }

      if (e.key === "Enter" && highlightedIndex >= 0) {
        e.preventDefault();
        const option = filteredOptions[highlightedIndex];
        if (option) onSelect(option);
      }

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    },
    [filteredOptions, highlightedIndex, setHighlightedIndex, onSelect, onClose, onTab]
  );
};

export const useClickOutside = (
  wrapperRef: RefObject<HTMLDivElement>,
  setIsOpen: (isOpen: boolean) => void,
  additionalRefs?: RefObject<HTMLElement>[]
) => {
  const handleClickOutside = useCallback(
    (event: MouseEvent) => {
      const target = event.target as Node;

      // If click is inside the main wrapper, ignore
      if (wrapperRef.current?.contains(target)) return;

      // If click is inside any of the additional refs (e.g., portal content), ignore
      if (additionalRefs && additionalRefs.length > 0) {
        for (const ref of additionalRefs) {
          if (ref?.current?.contains(target)) return;
        }
      }

      // Otherwise, close
      setIsOpen(false);
    },
    [wrapperRef, setIsOpen, additionalRefs]
  );

  useEffect(() => {
    document.addEventListener("mousedown", handleClickOutside, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside, true);
    };
  }, [handleClickOutside]);

  return handleClickOutside;
};

/**
 * Whether the typed term is too short to query a selector that requires a minimum length. An empty
 * term is not "below": it stands for the default, unfiltered list.
 */
export const isBelowSearchThreshold = (term: string, minSearchChars = 0): boolean => {
  const length = term.trim().length;
  return minSearchChars > 0 && length > 0 && length < minSearchChars;
};

const NON_SEARCH_DATASOURCES: ReadonlySet<string> = new Set([COMBO_TABLE_DATASOURCE, AD_LIST_DATASOURCE]);

/**
 * Whether a selector datasource is a search selector (OBUISEL) that can sit on a large table. TableDir
 * combos and reference lists are small and keep their usual behavior.
 */
export const isSearchSelectorDatasource = (datasourceName?: string): boolean =>
  Boolean(datasourceName) && !NON_SEARCH_DATASOURCES.has(datasourceName as string);

/** Hint telling the user how many characters a search selector needs; empty when there is no minimum. */
export const getMinCharsHint = (t: (key: "form.select.minCharsHint") => string, minSearchChars = 0): string =>
  minSearchChars > 0 ? formatMessage(t("form.select.minCharsHint"), minSearchChars) : "";

export const useSearchHandler = (onSearch?: (term: string) => void) => {
  const debouncedSetSearchTerm = useDebounce(onSearch);

  return useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const term = e.target.value;

      if (debouncedSetSearchTerm) {
        debouncedSetSearchTerm(term);
      }

      return term;
    },
    [debouncedSetSearchTerm]
  );
};

/**
 * Search handler of a selector that also tells whether a typed term still waits for its debounced search. While
 * it waits the dropdown shows that it is loading, instead of "No options found" for the options of the previous
 * term (ETP-6431).
 *
 * @param onSearch - Server search of the selector, run after the debounce
 * @param minSearchChars - Shorter terms are not searched, so they never wait for a search
 * @returns The change handler of the search input and whether a search is pending
 */
export const usePendingSearch = (onSearch?: (term: string) => void, minSearchChars = 0) => {
  const [isSearchPending, setIsSearchPending] = useState(false);

  const runSearch = useCallback(
    (term: string) => {
      setIsSearchPending(false);
      onSearch?.(term);
    },
    [onSearch]
  );
  const handleSearch = useSearchHandler(onSearch ? runSearch : undefined);

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const term = handleSearch(e);
      if (onSearch && !isBelowSearchThreshold(term, minSearchChars)) {
        setIsSearchPending(true);
      }
      return term;
    },
    [handleSearch, onSearch, minSearchChars]
  );

  return { handleSearchChange, isSearchPending };
};

export const useInfiniteScroll = (
  listRef: React.RefObject<HTMLUListElement>,
  loading: boolean,
  hasMore: boolean,
  onLoadMore?: () => void
) => {
  return useCallback(() => {
    if (!listRef.current || loading || !hasMore) return;

    const list = listRef.current;
    const scrollBottom = list.scrollTop + list.clientHeight;

    if (scrollBottom >= list.scrollHeight * 0.9) {
      onLoadMore?.();
    }
  }, [listRef, loading, hasMore, onLoadMore]);
};

export const useHoverHandlers = (setIsHovering: (isHovering: boolean) => void) => {
  return {
    handleMouseEnter: useCallback(() => {
      setIsHovering(true);
    }, [setIsHovering]),
    handleMouseLeave: useCallback(() => {
      setIsHovering(false);
    }, [setIsHovering]),
  };
};

export const useFocusHandler = (onFocus?: () => void) => {
  return useCallback(() => {
    onFocus?.();
  }, [onFocus]);
};

export const useSearchTermHandler = (
  handleSearchChange: (e: React.ChangeEvent<HTMLInputElement>) => string,
  setSearchTerm: (term: string) => void
) => {
  return useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const term = handleSearchChange(e);
      setSearchTerm(term);
    },
    [handleSearchChange, setSearchTerm]
  );
};

export const useOpenDropdownEffect = (
  isOpen: boolean,
  setSearchTerm: (term: string) => void,
  setHighlightedIndex: (index: number) => void,
  searchInputRef: React.RefObject<HTMLInputElement>
) => {
  useEffect(() => {
    if (isOpen) {
      setSearchTerm("");
      setHighlightedIndex(0);
      setTimeout(() => searchInputRef.current?.focus(), 1);
    }
  }, [isOpen, setSearchTerm, setHighlightedIndex, searchInputRef]);
};

export const handleKeyboardActivation = (e: React.KeyboardEvent, callback: () => void) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    callback();
  }
};
