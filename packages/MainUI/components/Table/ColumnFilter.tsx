import { formatMessage } from "@/utils/formatMessage";
import type React from "react";
import { useCallback, useMemo } from "react";
import type { Column } from "@workspaceui/api-client/src/api/types";
import {
  ColumnFilterUtils,
  type ColumnFilterState,
  type FilterOption,
} from "@workspaceui/api-client/src/utils/column-filter-utils";
import { MultiSelect } from "../Form/FormView/selectors/components/MultiSelect";
import { TreeColumnFilter } from "./TreeColumnFilter";
import { useTranslation } from "@/hooks/useTranslation";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import { SELECTOR_MIN_SEARCH_CHARS } from "@/hooks/datasource/constants";
import { isBelowSearchThreshold, isSearchSelectorDatasource } from "@/utils/selectorUtils";
import type { CharacteristicsFilterContext } from "@/utils/table/characteristicsFilter";

const TREE_REFERENCE_IDS: Set<string> = new Set([
  FIELD_REFERENCE_CODES.TREE_REFERENCE.id,
  FIELD_REFERENCE_CODES.PRODUCT_CHARACTERISTICS.id,
]);

const isTreeColumn = (column: Column): boolean =>
  !!column.column?.reference && TREE_REFERENCE_IDS.has(column.column.reference);

export interface ColumnFilterProps {
  column: Column;
  filterState?: ColumnFilterState;
  onFilterChange: (selectedOptions: FilterOption[]) => void;
  onLoadOptions?: (searchQuery?: string) => void;
  onLoadMoreOptions?: (searchQuery?: string) => void;
  /** Grid of a Product Characteristics column; with it the column uses the Classic characteristics tree. */
  characteristicsContext?: CharacteristicsFilterContext;
}

const isCharacteristicsColumn = (column: Column): boolean =>
  column.column?.reference === FIELD_REFERENCE_CODES.PRODUCT_CHARACTERISTICS.id;

export const ColumnFilter: React.FC<ColumnFilterProps> = ({
  column,
  filterState,
  onFilterChange,
  onLoadOptions,
  onLoadMoreOptions,
  characteristicsContext,
}) => {
  const { t } = useTranslation();

  // Search selector columns list their values from a possibly large table, so their filter waits for a
  // minimum of typed characters before querying.
  const minSearchChars = isSearchSelectorDatasource(column.selectorDatasourceName as string | undefined)
    ? SELECTOR_MIN_SEARCH_CHARS
    : 0;

  // All hooks must be called unconditionally
  const handleSearchChange = useCallback(
    (searchQuery: string) => {
      const isBooleanColumn =
        column.type === "boolean" || column.column?._identifier === "YesNo" || column.column?.reference === "20";

      if (isBelowSearchThreshold(searchQuery, minSearchChars)) return;

      if (onLoadOptions && !isBooleanColumn) onLoadOptions(searchQuery);
    },
    [column, onLoadOptions, minSearchChars]
  );

  // Compute values after hooks
  const isBooleanColumn =
    column.type === "boolean" || column.column?._identifier === "YesNo" || column.column?.reference === "20";

  const isTree = isTreeColumn(column);
  const supportsDropdown = isBooleanColumn || isTree || ColumnFilterUtils.supportsDropdownFilter(column);

  const booleanOptions = useMemo<FilterOption[]>(
    () => [
      { id: "true", label: t("common.trueText"), value: "true" },
      { id: "false", label: t("common.falseText"), value: "false" },
    ],
    [t]
  );

  const availableOptions = useMemo(() => {
    if (isBooleanColumn) return booleanOptions;

    const loaded = (filterState?.availableOptions || [])
      .filter((option) => !option.isTextSearch)
      .map((option) => ({
        id: option.id,
        label: option.label,
        value: option.value ?? option.id,
        parentId: option.parentId,
        isCharacteristic: option.isCharacteristic,
      }));

    // Ensure selected options are always present for label display, even before the dropdown loads
    const selected = (filterState?.selectedOptions || []).filter(
      (o) => !o.isTextSearch && !loaded.some((l) => l.id === o.id)
    );

    return [...selected, ...loaded];
  }, [isBooleanColumn, filterState?.availableOptions, filterState?.selectedOptions, booleanOptions]);

  if (!supportsDropdown) return null;

  // Treat boolean columns the same as LIST columns: use filterState?.selectedOptions directly
  const selectedValues = (filterState?.selectedOptions || [])
    .filter((option) => !option.isTextSearch)
    .map((option) => option.id);

  const handleSelectionChange = (selectedIds: string[]) => {
    const selectedOptions = (availableOptions || []).filter((option) => selectedIds.includes(option.id));
    onFilterChange(selectedOptions);
  };

  const handleLoadMore = () => {
    if (onLoadMoreOptions && (ColumnFilterUtils.isTableDirColumn(column) || isTree) && !isBooleanColumn) {
      onLoadMoreOptions(filterState?.searchQuery);
    }
  };

  if (isTree && characteristicsContext && isCharacteristicsColumn(column)) {
    return (
      <TreeColumnFilter
        column={column}
        entityName={characteristicsContext.entityName}
        characteristicsContext={characteristicsContext}
        appliedOptions={filterState?.selectedOptions ?? []}
        onSelectionChange={(_selectedIds, selectedOptions) => onFilterChange(selectedOptions ?? [])}
        placeholder={formatMessage(t("table.placeholders.filterBy"), column.name || column.columnName)}
        data-testid="TreeColumnFilter__characteristics"
      />
    );
  }

  if (isTree) {
    return (
      <TreeColumnFilter
        options={availableOptions}
        selectedValues={selectedValues}
        onSelectionChange={handleSelectionChange}
        onSearch={handleSearchChange}
        onFocus={onLoadOptions}
        onLoadMore={handleLoadMore}
        loading={filterState?.loading || false}
        hasMore={filterState?.hasMore || false}
        placeholder={formatMessage(t("table.placeholders.filterBy"), column.name || column.columnName)}
        filterState={filterState}
        data-testid="TreeColumnFilter__a8fea9"
      />
    );
  }

  return (
    <MultiSelect
      options={availableOptions}
      selectedValues={selectedValues}
      onSelectionChange={handleSelectionChange}
      onSearch={handleSearchChange}
      onFocus={!isBooleanColumn ? onLoadOptions : undefined}
      onLoadMore={!isBooleanColumn ? handleLoadMore : undefined}
      loading={filterState?.loading || false}
      hasMore={filterState?.hasMore || false}
      placeholder={formatMessage(t("table.placeholders.filterBy"), column.name || column.columnName)}
      maxHeight={200}
      data-testid="MultiSelect__a8fea9"
      enableTextFilterLogic={true}
      minSearchChars={minSearchChars}
    />
  );
};
