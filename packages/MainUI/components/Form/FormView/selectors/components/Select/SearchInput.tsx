import { memo } from "react";
import { useTranslation } from "@/hooks/useTranslation";

const SearchInput = memo(
  ({
    searchTerm,
    searchInputRef,
    handleSetSearchTerm,
    handleKeyDown,
    handleSearchBlur,
    handleFocus,
    placeholder,
  }: {
    searchTerm: string;
    searchInputRef: React.RefObject<HTMLInputElement>;
    handleSetSearchTerm: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handleKeyDown: (e: React.KeyboardEvent) => void;
    handleSearchBlur: (e: React.FocusEvent<HTMLInputElement>) => void;
    handleFocus: () => void;
    placeholder?: string;
  }) => {
    const { t } = useTranslation();
    // The hint is translated unless the caller sends its own
    const hint = placeholder ?? t("multiselect.searchPlaceholder");
    return (
      <div className="p-2">
        <input
          ref={searchInputRef}
          value={searchTerm}
          onChange={handleSetSearchTerm}
          onKeyDown={handleKeyDown}
          onBlur={handleSearchBlur}
          placeholder={hint}
          // A hint longer than the box ends in an ellipsis instead of mid-word; the full hint shows on hover
          title={hint}
          className="w-full p-2 text-sm text-ellipsis border border-baseline-30 rounded focus:outline-none focus:border-dynamic-main focus:ring-1 focus:ring-dynamic-light"
          aria-label={t("multiselect.searchOptions")}
          onFocus={handleFocus}
        />
      </div>
    );
  }
);
SearchInput.displayName = "SearchInput";

export default SearchInput;
