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

import { NEW_RECORD_ID } from "@/utils/url/constants";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import type {
  MRT_ColumnFiltersState,
  MRT_ExpandedState,
  MRT_VisibilityState,
  MRT_SortingState,
} from "material-react-table";
import {
  type Criteria,
  type DatasourceOptions,
  type EntityData,
  type Column,
  UIPattern,
} from "@workspaceui/api-client/src/api/types";
import type { FilterOption, ColumnFilterState } from "@workspaceui/api-client/src/utils/column-filter-utils";
import { ColumnFilterUtils } from "@workspaceui/api-client/src/utils/column-filter-utils";
import { useSearch } from "../../contexts/searchContext";
import { useLanguage } from "../../contexts/language";
import { useTabContext } from "../../contexts/tab";
import { useWindowStore } from "@/stores/windowStore";
import { useCurrentWindowIdentifier } from "../../contexts/CurrentWindowContext";
import { useToolbarCommands } from "../../contexts/ToolbarContext";
import { useTableStatePersistenceTab } from "../useTableStatePersistenceTab";
import { useSettledParent } from "@/hooks/table/useSettledParent";
import { useInitialViewPending } from "@/hooks/table/useInitialViewPending";
import { useParentRecordPending } from "@/hooks/table/useParentRecordPending";
import { useTreeModeMetadata } from "../useTreeModeMetadata";
import { useDatasource } from "../useDatasource";
import { useColumns } from "./useColumns";
import { useColumnFilters } from "@workspaceui/api-client/src/hooks/useColumnFilters";
import { useColumnFilterData } from "@workspaceui/api-client/src/hooks/useColumnFilterData";
import { buildGridFilterParams, loadSelectFilterOptions, loadTableDirFilterOptions } from "@/utils/columnFilterHelpers";
import type { ExpandedState, Updater } from "@tanstack/react-table";
import { isEmptyObject } from "@/utils/commons";
import {
  mapSummariesToBackend,
  getSummaryCriteria,
  getDefaultImplicitFilter,
  resolveImplicitFilterToggle,
} from "@/utils/table/utils";
import { SearchUtils, LegacyColumnFilterUtils } from "@workspaceui/api-client/src/utils/search-utils";
import {
  buildAncestorContext,
  buildParentSessionContext,
  buildRecordContext,
  type EtendoContext,
} from "@/utils/contextUtils";
import { useSelected } from "../../hooks/useSelected";
import {
  getFetchPageSize,
  getTreeFetchLimit,
  isTooManyNodesResponse,
  TOO_MANY_NODES_MESSAGE,
} from "@/utils/table/treeMode";
import { toast } from "sonner";
import {
  type GroupingSort,
  buildGroupedMultiSortBy,
  buildMultiSortBy,
  getActiveGroupColumnId,
  getGroupingMaxRecords,
  resolveEffectiveSorts,
} from "@/utils/table/grouping";
import {
  ORDER_BY_PARAM,
  getIndicatorSorts,
  isDefaultSortingActive,
  resolveTabDefaultSorts,
} from "@/utils/table/defaultOrderBy";
import { resolveSortProperty } from "@/utils/table/sortProperty";
import { buildBaseCriteria, resolveParentFieldName } from "@/utils/criteriaUtils";
import { isSrOneToOneExtension } from "@/utils/window/utils";
import { parseColumns } from "@/utils/tableColumns";
import { buildTabExtraProperties } from "@/utils/table/extraProperties";
import { keepKnownSorts } from "@/utils/table/knownSorts";

interface UseTableDataParams {
  isTreeMode: boolean;
  treeSearchTerm?: string;
  onColumnFilter?: (columnId: string, selectedOptions: FilterOption[]) => void;
  onLoadFilterOptions?: (columnId: string, searchQuery?: string) => Promise<FilterOption[]>;
  onLoadMoreFilterOptions?: (columnId: string, searchQuery?: string) => Promise<FilterOption[]>;
}

export interface SummaryResult {
  value: number | string;
}

interface UseTableDataReturn {
  // Data
  displayRecords: EntityData[];
  records: EntityData[];
  columns: Column[];

  // State
  expanded: MRT_ExpandedState;
  loading: boolean;
  error: Error | null;

  // Tree mode
  shouldUseTreeMode: boolean;
  treeEntity: string;
  referencedTableId?: string;
  canMoveTreeNodes: boolean;

  // Handlers
  handleMRTColumnFiltersChange: (
    updaterOrValue: MRT_ColumnFiltersState | ((prev: MRT_ColumnFiltersState) => MRT_ColumnFiltersState)
  ) => void;
  handleMRTColumnVisibilityChange: (
    updaterOrValue: MRT_VisibilityState | ((prev: MRT_VisibilityState) => MRT_VisibilityState)
  ) => void;
  handleMRTSortingChange: (updaterOrValue: MRT_SortingState | ((prev: MRT_SortingState) => MRT_SortingState)) => void;
  handleMRTColumnOrderChange: (updaterOrValue: string[] | ((prev: string[]) => string[])) => void;
  handleColumnFilterChange: (columnId: string, selectedOptions: FilterOption[]) => Promise<void>;
  handleDateTextFilterChange: (columnId: string, filterValue: string) => void;
  handleLoadFilterOptions: (columnId: string, searchQuery?: string) => Promise<FilterOption[]>;
  handleLoadMoreFilterOptions: (columnId: string, searchQuery?: string) => Promise<FilterOption[]>;
  handleMRTExpandChange: ({ newExpanded }: { newExpanded: Updater<ExpandedState> }) => void;

  // Actions
  toggleImplicitFilters: () => void;
  fetchMore: () => void;
  refetch: (options?: { silent?: boolean }) => Promise<void>;
  removeRecordLocally: ((id: string) => void) | null;
  updateRecordLocally: (recordId: string, updatedRecord: EntityData) => void;
  addRecordLocally: (newRecord: EntityData) => void;
  hasMoreRecords: boolean;
  applyQuickFilter: (
    columnId: string,
    filterId: string,
    filterValue: string | number,
    filterLabel: string
  ) => Promise<void>;
  isImplicitFilterApplied: boolean;
  tableColumnFilters: MRT_ColumnFiltersState;
  tableColumnVisibility: MRT_VisibilityState;
  fetchSummary: (summaries: Record<string, string>) => Promise<Record<string, number | string> | null>;
  /** Params of the grid's current query, without paging (see `useDatasource`). */
  getRequestParams: () => DatasourceOptions;
  /** Default sorts of the tab: what the grid is sorted by until the user sorts it. */
  defaultSorts: GroupingSort[];
}

export const useTableData = ({
  isTreeMode,
  treeSearchTerm = "",
  onColumnFilter,
  onLoadFilterOptions,
  onLoadMoreFilterOptions,
}: UseTableDataParams): UseTableDataReturn => {
  // State
  const [expanded, setExpanded] = useState<MRT_ExpandedState>({});
  const [loadedNodes, setLoadedNodes] = useState<Set<string>>(new Set());
  const [childrenData, setChildrenData] = useState<Map<string, EntityData[]>>(new Map());
  const [flattenedRecords, setFlattenedRecords] = useState<EntityData[]>([]);
  const [prevShouldUseTreeMode, setPrevShouldUseTreeMode] = useState<boolean | null>(null);

  const expandedRef = useRef<MRT_ExpandedState>({});
  const hasBeenInGridMode = useRef<boolean>(false);

  // Contexts and hooks
  const { searchQuery } = useSearch();
  const { language, getLabel } = useLanguage();
  const { tab, parentTab, parentRecord, parentRecords } = useTabContext();
  const windowIdentifier = useCurrentWindowIdentifier();

  // Zustand store — stable action references
  const setTabInitializedWithDirectLink = useWindowStore((s) => s.setTabInitializedWithDirectLink);

  // Zustand store — imperative getters
  const getTabInitializedWithDirectLink = useCallback((windowIdentifier: string, tabId: string): boolean => {
    return useWindowStore.getState().windows[windowIdentifier]?.tabs[tabId]?.initializedWithDirectLink ?? false;
  }, []);
  const { setIsImplicitFilterApplied: setToolbarFilterApplied } = useToolbarCommands();
  const { graph } = useSelected();

  const {
    tableColumnFilters,
    tableColumnVisibility,
    isImplicitFilterApplied,
    setTableColumnFilters,
    setTableColumnVisibility,
    setTableColumnSorting,
    setTableColumnOrder,
    setIsImplicitFilterApplied,
    tableColumnSorting,
    tableColumnGrouping,
    advancedCriteria,
    linkCriteria,
    clearLinkCriteria,
  } = useTableStatePersistenceTab({
    windowIdentifier: windowIdentifier || "",
    tabId: tab.id,
    tabLevel: tab.tabLevel,
  });
  const { treeMetadata } = useTreeModeMetadata(tab);

  // Computed values
  // When the graph hasn't been updated yet (e.g. parent cleared its children's selection on
  // its own selection), fall back to the URL-persisted selected record ID for the parent tab.
  // This prevents child tabs from showing an empty table while waiting for the graph to sync.
  // Reactive subscription — re-render when parent selection changes in the store
  const parentIdFromUrl = useWindowStore((s) => {
    if (!parentTab || !windowIdentifier) return undefined;
    return s.windows[windowIdentifier]?.tabs[parentTab.id]?.selectedRecord;
  });
  // The parent this tab fetches with: moving fast over parent records fetches the first and the last only.
  const {
    parentId,
    parentRecord: queryParentRecord,
    isPending: isParentPending,
  } = useSettledParent({ parentRecord, parentIdFromUrl });

  const shouldUseTreeMode = isTreeMode && treeMetadata.supportsTreeMode;
  const activeGroupColumnId = getActiveGroupColumnId(tableColumnGrouping, tab.window, shouldUseTreeMode);
  const treeEntity = (shouldUseTreeMode && treeMetadata.treeEntity) || tab.entityName;

  // Reactive subscription — re-render when form state changes
  const tabFormState = useWindowStore((s) =>
    windowIdentifier ? s.windows[windowIdentifier]?.tabs[tab.id]?.form : undefined
  );
  const hasSelectedRecord = !!tabFormState?.recordId && tabFormState.recordId !== NEW_RECORD_ID;

  // Parse columns
  const rawColumns = useMemo(() => {
    return parseColumns(Object.values(tab.fields));
  }, [tab.fields]);

  const initialIsFilterApplied = useMemo(() => getDefaultImplicitFilter(tab), [tab]);

  // Column filters
  const {
    columnFilters: advancedColumnFilters,
    setColumnFilter,
    setColumnFilters,
    setFilterOptions,
    loadFilterOptions,
    loadMoreFilterOptions,
  } = useColumnFilters({
    columns: rawColumns,
  });

  const { fetchFilterOptions } = useColumnFilterData();

  // Read when the options of a filter are requested: the datasource hook that provides it runs after the columns
  const getRequestParamsRef = useRef<() => DatasourceOptions>(() => ({}));
  const getFilterExtraParams = useCallback(
    (column: Column) => {
      const ownFilters = tableColumnFilters.filter(({ id }) => id === column.id || id === column.columnName);
      const ownCriteria = LegacyColumnFilterUtils.createColumnFilterCriteria(ownFilters, rawColumns);
      return buildGridFilterParams(getRequestParamsRef.current(), ownCriteria);
    },
    [rawColumns, tableColumnFilters]
  );

  // Column filter handlers
  const handleColumnFilterChange = useCallback(
    async (columnId: string, selectedOptions: FilterOption[]) => {
      setColumnFilter(columnId, selectedOptions);

      // Store complete FilterOption[] to preserve id, label, and value
      // This allows proper reconstruction of filter state when switching windows
      const mrtFilter =
        selectedOptions.length > 0
          ? {
              id: columnId,
              value: selectedOptions,
            }
          : null;

      setTableColumnFilters((prev) => {
        const filtered = prev.filter((f) => f.id !== columnId);
        return mrtFilter ? [...filtered, mrtFilter] : filtered;
      });

      onColumnFilter?.(columnId, selectedOptions);
    },
    [setColumnFilter, onColumnFilter, setTableColumnFilters]
  );

  const handleDateTextFilterChange = useCallback(
    (columnId: string, filterValue: string) => {
      // Find the column to get its columnName for consistent filter key
      const column = rawColumns.find((col: Column) => col.columnName === columnId || col.id === columnId);

      // Always use columnName as the filter ID for consistency
      const filterKey = column?.columnName || columnId;

      const hasContent = Boolean(filterValue?.trim());

      const mrtFilter = hasContent
        ? {
            id: filterKey,
            value: filterValue,
          }
        : null;

      setTableColumnFilters((prev) => {
        // Remove any previous filter for this column using any ID variant
        const filtered = prev.filter((f) => {
          if (column) {
            // Remove by columnName (new standard), id (old display name), or provided columnId
            return f.id !== column.columnName && f.id !== column.id && f.id !== columnId;
          }
          return f.id !== columnId;
        });
        return mrtFilter ? [...filtered, mrtFilter] : filtered;
      });
    },
    [rawColumns, setTableColumnFilters]
  );

  const handleLoadFilterOptions = useCallback(
    async (columnId: string, searchQuery?: string): Promise<FilterOption[]> => {
      const column = rawColumns.find((col: Column) => col.id === columnId || col.columnName === columnId);
      if (!column) {
        return [];
      }

      // Set loading state before fetching data
      await loadFilterOptions(columnId, searchQuery);

      // Handle TableDir columns (backend search)
      if (ColumnFilterUtils.isTableDirColumn(column)) {
        return loadTableDirFilterOptions({
          column,
          columnId,
          searchQuery,
          tabId: tab.id,
          entityName: tab.entityName,
          fetchFilterOptions,
          setFilterOptions,
          isImplicitFilterApplied: isImplicitFilterApplied ?? initialIsFilterApplied,
          extraParams: getFilterExtraParams(column),
        });
      }

      // Handle Select/List columns (static or reference)
      if (ColumnFilterUtils.supportsDropdownFilter(column)) {
        return loadSelectFilterOptions(column, columnId, searchQuery, setFilterOptions);
      }

      return [];
    },
    [
      rawColumns,
      fetchFilterOptions,
      setFilterOptions,
      loadFilterOptions,
      tab.id,
      treeEntity,
      isImplicitFilterApplied,
      initialIsFilterApplied,
      getFilterExtraParams,
    ]
  );

  const handleLoadMoreFilterOptions = useCallback(
    async (columnId: string, searchQuery?: string): Promise<FilterOption[]> => {
      const column = rawColumns.find((col: Column) => col.id === columnId || col.columnName === columnId);
      if (!column) {
        return [];
      }

      if (!ColumnFilterUtils.isTableDirColumn(column)) {
        return [];
      }

      const filterState = advancedColumnFilters.find((f) => f.id === columnId);
      const currentPage = filterState?.currentPage || 0;
      const currentSearchQuery = searchQuery || filterState?.searchQuery;

      loadMoreFilterOptions(columnId, currentSearchQuery);

      const pageSize = 20;
      const offset = currentPage * pageSize;

      return loadTableDirFilterOptions({
        column,
        columnId,
        searchQuery: currentSearchQuery,
        tabId: tab.id,
        entityName: tab.entityName,
        fetchFilterOptions,
        setFilterOptions,
        offset,
        pageSize,
        isImplicitFilterApplied: isImplicitFilterApplied ?? initialIsFilterApplied,
        extraParams: getFilterExtraParams(column),
      });
    },
    [
      rawColumns,
      fetchFilterOptions,
      setFilterOptions,
      loadMoreFilterOptions,
      tab.id,
      treeEntity,
      advancedColumnFilters,
      isImplicitFilterApplied,
      initialIsFilterApplied,
      getFilterExtraParams,
    ]
  );

  // Get columns with filter handlers
  const baseColumns = useColumns(tab, {
    onColumnFilter: onColumnFilter || handleColumnFilterChange,
    onDateTextFilterChange: handleDateTextFilterChange,
    onLoadFilterOptions: onLoadFilterOptions || handleLoadFilterOptions,
    onLoadMoreFilterOptions: onLoadMoreFilterOptions || handleLoadMoreFilterOptions,
    columnFilterStates: advancedColumnFilters,
    tableColumnFilters,
  });

  // Default sorts of the tab (order-by clause, record sort number or identifier), in priority order
  const defaultSorts = useMemo(() => resolveTabDefaultSorts(tab), [tab]);

  // Helper to find parent field name
  const getParentFieldName = useCallback((): { fieldName: string; directReference: boolean } => {
    // True 1:1 SR tabs share the same PK as the parent — filter by "id".
    // Non-1:1 SR tabs (e.g. Payment Plan) have distinct IDs and must use FK resolution.
    if (tab.uIPattern === UIPattern.EDIT_ONLY && parentTab && isSrOneToOneExtension(tab, parentTab)) {
      return { fieldName: "id", directReference: true };
    }

    if (!Array.isArray(tab?.parentColumns) || tab.parentColumns.length === 0) {
      return { fieldName: "_dummy", directReference: false };
    }

    if (!parentTab) {
      return { fieldName: tab.parentColumns[0] || "id", directReference: true };
    }

    const fieldName = resolveParentFieldName(tab, parentTab);
    return { fieldName, directReference: true };
  }, [tab, parentTab]);

  // Helper to resolve a column id to its property, the one a grouped grid groups and sorts by
  const resolveSortField = useCallback(
    (columnId: string) => {
      const field = Object.values(tab.fields).find((f) => f.name === columnId);
      return field?.hqlName || columnId;
    },
    [tab.fields]
  );

  // Helper to resolve the column ids of the sorts of a grouped grid to their properties
  const resolveSorts = useCallback(
    (sorts: readonly GroupingSort[]): GroupingSort[] =>
      keepKnownSorts(sorts, Object.values(tab.fields)).map((sort) => ({
        id: resolveSortField(sort.id),
        desc: sort.desc,
      })),
    [resolveSortField, tab.fields]
  );

  // Helper to apply sort options to query: every sorted column, in order, so the
  // server returns the rows as the grid (and the CSV export) shows them. As classic,
  // a reference is sorted by the name it shows.
  const applySortToOptions = useCallback(
    (options: DatasourceOptions, sorts: readonly GroupingSort[]) => {
      const fields = Object.values(tab.fields);
      const known = keepKnownSorts(sorts, fields);
      if (known.length === 0) return;

      options.sortBy = buildMultiSortBy(
        known.map((sort) => ({ id: resolveSortProperty(fields, sort.id), desc: sort.desc }))
      );
      options.isSorting = true;
    },
    [tab.fields]
  );

  // Helper to apply the order to query: as classic, the tab order-by clause always travels untouched as
  // `_orderBy` and `_sortBy` (which takes precedence on the server) only when the user changed the sort.
  const applyOrderToOptions = useCallback(
    (options: DatasourceOptions, sorts: readonly GroupingSort[]) => {
      const orderByClause = tab.hqlorderbyclause;
      if (!orderByClause) {
        applySortToOptions(options, sorts);
        return;
      }
      options[ORDER_BY_PARAM] = orderByClause;
      if (!isDefaultSortingActive(sorts, defaultSorts)) {
        applySortToOptions(options, sorts);
      }
    },
    [applySortToOptions, defaultSorts, tab.hqlorderbyclause]
  );

  // Helper to apply grouping to query: as classic, a grouped grid loads up to the
  // grouping limit + 1 records at once (to detect an oversized dataset), sorted by
  // the grouped column first and by the current sorts inside each group.
  const applyGroupingToOptions = useCallback(
    (options: DatasourceOptions, groupColumnId: string, sorts: readonly GroupingSort[]) => {
      options.pageSize = getGroupingMaxRecords(tab.window) + 1;
      options.sortBy = buildGroupedMultiSortBy(resolveSortField(groupColumnId), resolveSorts(sorts));
      options.isSorting = true;
    },
    [resolveSortField, resolveSorts, tab.window]
  );

  // What the records depend on. The context of the record selected in this tab is not part of it: it travels in
  // every request (withOwnRecordContext) but, as in classic, selecting a record never reloads its own grid.
  const { query, parentContext } = useMemo((): { query: DatasourceOptions; parentContext: EtendoContext } => {
    const { fieldName } = getParentFieldName();
    const value = fieldName === "_dummy" ? new Date().getTime() : parentId;
    const operator = "equals";

    const extraProperties = buildTabExtraProperties(tab.fields);

    const options: DatasourceOptions = {
      windowId: tab.window,
      tabId: tab.id,
      isImplicitFilterApplied: isImplicitFilterApplied ?? initialIsFilterApplied,
      pageSize: getFetchPageSize(shouldUseTreeMode, tab.window),
      ...(extraProperties ? { _extraProperties: extraProperties } : {}),
      _className: "OBViewDataSource",
      Constants_IDENTIFIER: "_identifier",
      Constants_FIELDSEPARATOR: "$",
    };

    // Add Etendo Classic Context Variables of the ancestors (the direct parent with the record this tab fetches with)
    const context = buildAncestorContext(tab, graph, queryParentRecord);
    // Merge context into params (using casting if necessary as DatasourceOptions might be strict)
    Object.assign(options, context);
    let parentContext: EtendoContext = {};

    if (language) {
      options.language = language;
    }

    // Build base criteria (handling Parent-Child or Dummy fallback via disableParentKeyProperty)
    const baseCriteria = buildBaseCriteria({ tab, parentTab, parentId });
    if (baseCriteria.length > 0) {
      options.criteria = baseCriteria.map((c) => ({
        ...c,
        _constructor: "AdvancedCriteria",
      })) as any;
    } else if (value && value !== "" && value !== undefined && fieldName !== "_dummy") {
      // Fallback: standard criteria filter
      options.criteria = [
        {
          fieldName,
          value,
          operator,
          _constructor: "AdvancedCriteria",
        },
      ] as any;
    }

    // Set constructor and operator for AdvancedCriteria compatibility
    options._constructor = "AdvancedCriteria";
    options.operator = "and";

    if (parentTab?.entityName && parentId) {
      // Classic sends the parent record's session properties along with every child fetch
      // (ob-view-grid.js:2736). The server answers @AD_Org_ID@ / @AD_Client_ID@ inside a child
      // tab's hqlwhereclause by reading exactly these params, so a missing organization leaves
      // the variable empty and AD_ISORGINCLUDED drops every row.
      parentContext = {
        ...buildParentSessionContext(parentTab, queryParentRecord ?? graph.getSelected(parentTab)),
        // Keep existing format for backward compat (e.g. Process Request datasource)
        [`@${parentTab.entityName}.id@`]: parentId,
        // OB Classic context variable format for hqlwhereclause substitution
        // e.g. ETASK_Task → @ETASK_TASK_ID@
        [`@${parentTab.entityName.toUpperCase()}_ID@`]: parentId,
      };
      Object.assign(options, parentContext);
    }

    // Apply the advanced filter of the user and the one of the link that opened the tab
    const tabCriteria: Criteria[] = [advancedCriteria, linkCriteria].filter(Boolean);
    if (tabCriteria.length > 0) {
      options.criteria = [...((options.criteria as Criteria[] | undefined) ?? []), ...tabCriteria];
    }

    // Apply sorting
    const currentSorts = resolveEffectiveSorts(tableColumnSorting, defaultSorts);
    applyOrderToOptions(options, currentSorts);

    // Apply grouping (overrides page size and sort while the grid is grouped)
    if (activeGroupColumnId) {
      applyGroupingToOptions(options, activeGroupColumnId, currentSorts);
    }

    return { query: options, parentContext };
  }, [
    activeGroupColumnId,
    applyGroupingToOptions,
    tab,
    initialIsFilterApplied,
    isImplicitFilterApplied,
    parentId,
    queryParentRecord,
    language,
    tableColumnSorting,
    advancedCriteria,
    linkCriteria,
    defaultSorts,
    applyOrderToOptions,
    graph,
    parentTab,
    getParentFieldName,
    shouldUseTreeMode,
  ]);

  // The record selected in this tab, read when a request is sent: it overrides the ancestors, never the parent
  // context the query wrote after them (same precedence as when it was part of the query).
  const parentContextRef = useRef(parentContext);
  parentContextRef.current = parentContext;
  const withOwnRecordContext = useCallback(
    (params: DatasourceOptions): DatasourceOptions => ({
      ...params,
      ...buildRecordContext(tab, graph.getSelected(tab)),
      ...parentContextRef.current,
    }),
    [tab, graph]
  );

  // Tree options
  const treeOptions = useMemo(
    () =>
      shouldUseTreeMode
        ? {
            isTreeMode: true,
            windowId: tab.window,
            tabId: tab.id,
            referencedTableId: treeMetadata.referencedTableId,
            parentId: -1,
          }
        : undefined,
    [shouldUseTreeMode, tab.id, tab.window, treeMetadata.referencedTableId]
  );

  // Skip condition
  // A child tab should fetch data when:
  //   - there IS a parent selection (from graph OR from URL state), AND
  //   - the parent does NOT have multiple records selected simultaneously (ambiguous context).
  // Using parentIdFromUrl as fallback handles the case where the graph cleared the parent's
  // child selections (e.g. when a grandparent record was selected) but the URL still holds a
  // valid parent record ID.
  const skip = useMemo(() => {
    if (!parentTab) return false;
    const hasParentSelection = parentId !== "";
    if (!hasParentSelection) {
      return true;
    }
    // If the graph has multi-selection active (>1 records), skip to avoid ambiguity.
    if (parentRecords && parentRecords.length > 1) {
      return true;
    }
    return false;
  }, [parentTab, parentRecords, parentId]);

  // The first load waits for the default saved view (or the stored columns) of the tab, so it is made once and
  // already with them, as in classic.
  const isInitialViewPending = useInitialViewPending(windowIdentifier || "", tab.id);
  // A recovered or linked window knows the parent id before the parent record: the first load waits for it
  const isParentRecordPending = useParentRecordPending({
    windowIdentifier: windowIdentifier || "",
    parentTabId: parentTab?.id,
    parentId,
    parentRecord: queryParentRecord,
  });

  // Stable columns for datasource
  const stableDatasourceColumns = useMemo(() => {
    return rawColumns;
  }, [rawColumns]);

  // Use datasource hook
  const {
    fetchMore,
    records,
    removeRecordLocally,
    updateRecordLocally,
    addRecordLocally,
    error,
    refetch: datasourceRefetch,
    loading,
    hasMoreRecords,
    getRequestParams,
    isTreeLimitExceeded,
  } = useDatasource({
    entity: treeEntity,
    params: query,
    columns: stableDatasourceColumns,
    searchQuery,
    skip: skip || isInitialViewPending || isParentRecordPending,
    treeOptions,
    activeColumnFilters: tableColumnFilters,
    isImplicitFilterApplied: isImplicitFilterApplied ?? initialIsFilterApplied,
    // Position-navigate only while a form is open (grid behind the form). In grid
    // mode an `id` filter (e.g. reconstructed ancestor tabs from a linked-item nav)
    // must hard-filter to the single record, matching Classic.
    enableDirectNavigation: tabFormState?.mode === "form",
    withRequestContext: withOwnRecordContext,
  });
  getRequestParamsRef.current = getRequestParams;

  // Classic shows OBUIAPP_TooManyNodes when a tree request returns more nodes than TreeDatasourceFetchLimit;
  // the tree stays empty and the filters on screen, so the user can narrow them down.
  const notifyTreeLimitExceeded = useCallback(() => {
    toast.error(getLabel(TOO_MANY_NODES_MESSAGE));
  }, [getLabel]);

  useEffect(() => {
    if (isTreeLimitExceeded) {
      notifyTreeLimitExceeded();
    }
  }, [isTreeLimitExceeded, notifyTreeLimitExceeded]);

  // Apply client-side search filter in tree mode (keeps matches + ancestor chain)
  const filteredFlattenedRecords = useMemo(() => {
    if (!shouldUseTreeMode || !treeSearchTerm) return flattenedRecords;

    const lowerSearch = treeSearchTerm.toLowerCase();
    const matchIds = new Set(
      flattenedRecords
        .filter((r) =>
          String(r._identifier || r.name || "")
            .toLowerCase()
            .includes(lowerSearch)
        )
        .map((r) => String(r.id))
    );
    const keepIds = new Set(matchIds);
    const idMap = new Map(flattenedRecords.map((r) => [String(r.id), r]));

    for (const id of matchIds) {
      let current = idMap.get(id);
      while (current) {
        let parentId: string | null;
        if (current.parentId) {
          parentId = String(current.parentId);
        } else if (current.__treeParentId) {
          parentId = String(current.__treeParentId);
        } else {
          parentId = null;
        }
        if (!parentId || keepIds.has(parentId)) break;
        keepIds.add(parentId);
        current = idMap.get(parentId);
      }
    }

    return flattenedRecords.filter((r) => keepIds.has(String(r.id)));
  }, [shouldUseTreeMode, treeSearchTerm, flattenedRecords]);

  // Display records (tree mode uses flattened+filtered, normal mode uses original records)
  const displayRecords = shouldUseTreeMode ? filteredFlattenedRecords : records;

  // Load child nodes for tree mode
  const loadChildNodes = useCallback(
    async (parentId: string, force = false) => {
      if (!shouldUseTreeMode || (!force && loadedNodes.has(parentId))) {
        return;
      }

      try {
        const childTreeOptions = {
          isTreeMode: true,
          windowId: tab.window,
          tabId: tab.id,
          referencedTableId: treeMetadata.referencedTableId,
          parentId: parentId,
        };

        const childQuery = withOwnRecordContext(query);

        const { datasource } = await import("@workspaceui/api-client/src/api/datasource");

        // Generate filters
        const searchCriteriaArray =
          searchQuery && stableDatasourceColumns
            ? // @ts-ignore
              SearchUtils.createSearchCriteria(stableDatasourceColumns, searchQuery)
            : [];
        const columnFilterCriteria = LegacyColumnFilterUtils.createColumnFilterCriteria(
          tableColumnFilters,
          stableDatasourceColumns
        );

        const parentIdCriteria = {
          fieldName: "parentId",
          operator: "equals",
          value: parentId,
        };

        // Combine criteria
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const baseCriteria = (childQuery.criteria as any[]) || [];
        const finalCriteria = [...baseCriteria, ...searchCriteriaArray, ...columnFilterCriteria, parentIdCriteria];

        // As classic, a tree request asks for at most TreeDatasourceFetchLimit nodes
        const safePageSize = getTreeFetchLimit();
        const startRow = 0;
        const endRow = safePageSize;

        const processedParams = {
          ...childQuery,
          startRow,
          endRow,
          pageSize: safePageSize,
          // parentId: parentId, // Removed to match useDatasource behavior, now in criteria
          criteria: finalCriteria,
          tabId: childTreeOptions.tabId,
          windowId: childTreeOptions.windowId,
          referencedTableId: childTreeOptions.referencedTableId,
          _textMatchStyle: "substring",
        };

        const response = (await datasource.get(treeEntity, processedParams)) as {
          ok: boolean;
          data: { response?: { data?: EntityData[] } };
        };

        if (response.ok && isTooManyNodesResponse(response.data)) {
          notifyTreeLimitExceeded();
        } else if (response.ok && response.data?.response?.data) {
          const childNodes = response.data.response.data;

          setChildrenData((prev) => new Map(prev.set(parentId, childNodes)));
          setLoadedNodes((prev) => new Set(prev.add(parentId)));
        } else {
          console.error("❌ Error loading child nodes:", response);
        }
      } catch (error) {
        console.error("❌ Exception loading child nodes:", error);
      }
    },
    [
      shouldUseTreeMode,
      loadedNodes,
      notifyTreeLimitExceeded,
      treeEntity,
      tab,
      treeMetadata,
      query,
      withOwnRecordContext,
      searchQuery,
      tableColumnFilters,
      stableDatasourceColumns,
    ]
  );

  // Clear loaded nodes when filters change to force re-fetch
  const prevFiltersRef = useRef(tableColumnFilters);
  const prevSearchRef = useRef(searchQuery);

  useEffect(() => {
    const filtersChanged = prevFiltersRef.current !== tableColumnFilters;
    const searchChanged = prevSearchRef.current !== searchQuery;
    const modeChanged = prevShouldUseTreeMode !== shouldUseTreeMode;

    if (filtersChanged || searchChanged || modeChanged) {
      setLoadedNodes(new Set());
      setChildrenData(new Map());
      setExpanded({});
      prevFiltersRef.current = tableColumnFilters;
      prevSearchRef.current = searchQuery;
      if (modeChanged) {
        setPrevShouldUseTreeMode(shouldUseTreeMode);
      }
    }
  }, [tableColumnFilters, searchQuery, shouldUseTreeMode, prevShouldUseTreeMode]);

  // Auto-expand nodes that are parents of other nodes in the current record set (Tree Search behavior)
  useEffect(() => {
    if (shouldUseTreeMode && records.length > 0) {
      const parentIds = new Set(records.map((r) => String(r.parentId)));
      const newExpanded: MRT_ExpandedState = {};
      let hasChanges = false;

      for (const r of records) {
        const id = String(r.id);
        // If this record's ID is used as a parentId by another record in the list, it's a parent path node.
        if (parentIds.has(id)) {
          newExpanded[id] = true;
          hasChanges = true;
        }
      }

      if (hasChanges) {
        setExpanded((prev) => {
          // If prev is not an object (e.g. true/false for all), reset it
          const prevObj = typeof prev === "object" && prev !== null ? prev : {};
          return { ...prevObj, ...newExpanded };
        });
      }
    }
  }, [records, shouldUseTreeMode]);

  // Build flattened records for tree mode
  const buildFlattenedRecords = useCallback(
    (records: EntityData[], expandedState: MRT_ExpandedState, childrenMap: Map<string, EntityData[]>): EntityData[] => {
      const result: EntityData[] = [];
      const recordIds = new Set(records.map((r) => String(r.id)));
      const localChildren = new Map<string, EntityData[]>();
      const roots: EntityData[] = [];

      // Partition records into roots and children based on whether their parent is in the list
      for (const record of records) {
        const pId = record.parentId ? String(record.parentId) : null;
        if (pId && recordIds.has(pId)) {
          if (!localChildren.has(pId)) {
            localChildren.set(pId, []);
          }
          localChildren.get(pId)?.push(record);
        } else {
          roots.push(record);
        }
      }

      const sortRecords = (list: EntityData[]) => {
        return list.sort((a, b) => {
          // Compare seqno first
          if (typeof a.seqno === "number" && typeof b.seqno === "number") {
            if (a.seqno !== b.seqno) return a.seqno - b.seqno;
          }

          // Fallback to identifier/name string comparison
          const nameA = String(a._identifier || a.name || "").toLowerCase();
          const nameB = String(b._identifier || b.name || "").toLowerCase();

          if (nameA < nameB) return -1;
          if (nameA > nameB) return 1;
          return 0;
        });
      };

      const processNode = (record: EntityData, level = 0, parentTreeId?: string) => {
        const nodeWithLevel = {
          ...record,
          __level: level,
          __isParent: level === 0 ? true : record.showDropIcon === true,
          __originalParentId: record.parentId,
          __treeParentId: parentTreeId || null,
        } as EntityData;
        result.push(nodeWithLevel);

        const nodeId = String(record.id);
        const isExpanded = typeof expandedState === "object" && expandedState[nodeId];

        if (isExpanded) {
          const fetchedChildren = childrenMap.get(nodeId) || [];
          const localChildNodes = localChildren.get(nodeId) || [];

          // Merge and deduplicate
          const combinedChildrenMap = new Map<string, EntityData>();
          for (const child of [...fetchedChildren, ...localChildNodes]) {
            combinedChildrenMap.set(String(child.id), child);
          }

          const sortedChildren = sortRecords(Array.from(combinedChildrenMap.values()));

          for (const childRecord of sortedChildren) {
            processNode(childRecord, level + 1, nodeId);
          }
        }
      };

      const sortedRoots = sortRecords(roots);

      for (const rootRecord of sortedRoots) {
        processNode(rootRecord, 0);
      }
      return result;
    },
    []
  );

  // Column filters change handler
  const handleMRTColumnFiltersChange = useCallback(
    (updaterOrValue: MRT_ColumnFiltersState | ((prev: MRT_ColumnFiltersState) => MRT_ColumnFiltersState)) => {
      setTableColumnFilters(updaterOrValue);
    },
    [setTableColumnFilters]
  );

  // NOTE: this can implies some extra config
  const handleMRTColumnVisibilityChange = useCallback(
    (updaterOrValue: MRT_VisibilityState | ((prev: MRT_VisibilityState) => MRT_VisibilityState)) => {
      setTableColumnVisibility(updaterOrValue);
    },
    [setTableColumnVisibility]
  );

  const handleMRTSortingChange = useCallback(
    (updaterOrValue: MRT_SortingState | ((prev: MRT_SortingState) => MRT_SortingState)) => {
      setTableColumnSorting(updaterOrValue);
    },
    [setTableColumnSorting]
  );

  const handleMRTColumnOrderChange = useCallback(
    (updaterOrValue: string[] | ((prev: string[]) => string[])) => {
      setTableColumnOrder(updaterOrValue);
    },
    [setTableColumnOrder]
  );

  const handleMRTExpandChange = useCallback(
    ({ newExpanded }: { newExpanded: Updater<ExpandedState> }) => {
      const prevExpanded = expandedRef.current;
      const newExpandedState = typeof newExpanded === "function" ? newExpanded(expanded) : newExpanded;

      setExpanded(newExpandedState);
      expandedRef.current = newExpandedState;

      if (typeof newExpandedState === "object" && newExpandedState !== null && !Array.isArray(newExpandedState)) {
        const prevExpandedObj =
          typeof prevExpanded === "object" && prevExpanded !== null && !Array.isArray(prevExpanded) ? prevExpanded : {};

        const prevKeys = Object.entries(prevExpandedObj)
          .filter(([, value]) => value)
          .map(([key]) => key);
        const newKeys = Object.entries(newExpandedState)
          .filter(([, value]) => value)
          .map(([key]) => key);

        const expandedRowIds = newKeys.filter((k) => !prevKeys.includes(k));
        const collapsedRowIds = prevKeys.filter((k) => !newKeys.includes(k));

        for (const id of expandedRowIds) {
          const rowData = displayRecords.find((record) => String(record.id) === id);

          if (shouldUseTreeMode && rowData && rowData.__isParent !== false) {
            loadChildNodes(String(rowData.id));
          }
        }

        for (const id of collapsedRowIds) {
          setChildrenData((prev) => {
            const newMap = new Map(prev);
            newMap.delete(id);
            return newMap;
          });
          setLoadedNodes((prev) => {
            const newSet = new Set(prev);
            newSet.delete(id);
            return newSet;
          });
        }
      }
    },
    [expanded, displayRecords, shouldUseTreeMode, loadChildNodes]
  );

  // Funnel behavior (ETP-4381):
  //  - Direct-link view (an "id" filter is pinning a single record): clear it to return to the
  //    full, implicit-filtered list — same affordance as before.
  //  - Otherwise: symmetric toggle of the implicit filter using the effective value
  //    (state ?? metadata default), so it can be turned back ON, not only OFF. Keeping the
  //    button as a real toggle gives the user a way to restore consistency from the UI.
  //  - Opened with a filter by a link or a process: clear every filter, as the classic funnel.
  const handleToggleImplicitFilters = useCallback(() => {
    if (linkCriteria) {
      clearLinkCriteria();
      return;
    }
    const hasIdFilter = tableColumnFilters.some((f) => f.id === "id");
    const action = resolveImplicitFilterToggle({ hasIdFilter, isImplicitFilterApplied, initialIsFilterApplied });
    if (action.type === "clearColumnFilters") {
      handleMRTColumnFiltersChange([]);
    } else {
      setIsImplicitFilterApplied(action.value);
    }
  }, [
    tableColumnFilters,
    isImplicitFilterApplied,
    initialIsFilterApplied,
    setIsImplicitFilterApplied,
    handleMRTColumnFiltersChange,
    linkCriteria,
    clearLinkCriteria,
  ]);

  const hasInitializedDirectLink = useRef(false);

  /** Track when tab is in grid mode */
  useEffect(() => {
    const isGridMode = !tabFormState || tabFormState.mode !== "form";
    if (isGridMode && !hasBeenInGridMode.current) {
      hasBeenInGridMode.current = true;
    }
  }, [tabFormState]);

  /** Initialize implicit filter state */
  /** Initialize implicit filter state */
  useEffect(() => {
    if (!hasInitializedDirectLink.current) {
      const initializeDirectLink = () => {
        if (isImplicitFilterApplied !== false) {
          setIsImplicitFilterApplied(false);
        }

        const opensFullList = useWindowStore.getState().windows[windowIdentifier ?? ""]?.tabs[tab.id]?.opensFullList;
        if (!hasBeenInGridMode.current && !opensFullList && tabFormState?.recordId && windowIdentifier) {
          const currentIdFilter = tableColumnFilters.find((f) => f.id === "id");
          if (currentIdFilter?.value !== tabFormState.recordId) {
            setTableColumnFilters([{ id: "id", value: tabFormState.recordId }]);
          }
          setTabInitializedWithDirectLink(windowIdentifier, tab.id, true);
        }
        hasInitializedDirectLink.current = true;
      };

      const initializeDefault = () => {
        setIsImplicitFilterApplied(initialIsFilterApplied);
        hasInitializedDirectLink.current = true;
      };

      if (hasSelectedRecord && tabFormState?.mode === "form") {
        initializeDirectLink();
      } else if (isImplicitFilterApplied === undefined) {
        initializeDefault();
      }
    }
  }, [
    initialIsFilterApplied,
    isImplicitFilterApplied,
    setIsImplicitFilterApplied,
    hasSelectedRecord,
    tabFormState,
    setTableColumnFilters,
    tableColumnFilters,
    windowIdentifier,
    tab.id,
    setTabInitializedWithDirectLink,
  ]);

  /** Clear ID filter when returning to grid mode from manual navigation */
  useEffect(() => {
    if (!windowIdentifier) return;

    // If we are NOT in form mode (meaning we are in grid/table mode)
    const isGridMode = !tabFormState || tabFormState.mode !== "form";

    if (isGridMode) {
      const hasIdFilter = tableColumnFilters.some((f) => f.id === "id");
      const wasInitializedWithDirectLink = getTabInitializedWithDirectLink(windowIdentifier, tab.id);

      // Only clear the ID filter if we did NOT initialize with a direct link
      // This preserves the filter for direct link scenarios while clearing it for manual navigation
      if (hasIdFilter && !wasInitializedWithDirectLink) {
        setTableColumnFilters((prev) => prev.filter((f) => f.id !== "id"));

        // Restore implicit filters if they were initially applied and are currently disabled
        if (initialIsFilterApplied && isImplicitFilterApplied === false) {
          setIsImplicitFilterApplied(true);
        }
      }
    }
  }, [
    tabFormState,
    tableColumnFilters,
    setTableColumnFilters,
    initialIsFilterApplied,
    isImplicitFilterApplied,
    setIsImplicitFilterApplied,
    windowIdentifier,
    tab.id,
    getTabInitializedWithDirectLink,
  ]);

  /** Detect manual filter removal and clear direct link flag */
  useEffect(() => {
    if (!windowIdentifier) return;

    const hasIdFilter = tableColumnFilters.some((f) => f.id === "id");
    const wasInitializedWithDirectLink = getTabInitializedWithDirectLink(windowIdentifier, tab.id);

    // If the ID filter was removed manually and we had marked this as a direct link,
    // clear the direct link flag so future navigation behaves like manual navigation
    if (!hasIdFilter && wasInitializedWithDirectLink) {
      setTabInitializedWithDirectLink(windowIdentifier, tab.id, false);
    }
  }, [tableColumnFilters, windowIdentifier, tab.id, getTabInitializedWithDirectLink, setTabInitializedWithDirectLink]);

  // Clear filters when parent selection changes
  // This ensures that if we were filtering by a specific ID (e.g. from direct link),
  // changing the parent record will reset the view to show all child records for the new parent
  // Uses the settled parent id, the same one the query is built with.
  const prevParentIdRef = useRef<string | undefined>(parentId || undefined);

  useEffect(() => {
    // Only clear filters if the parent ID has actually CHANGED from a previous valid ID
    // This prevents clearing filters on initial load when the parent ID is first set
    if (parentId && prevParentIdRef.current && parentId !== prevParentIdRef.current) {
      const hasIdFilter = tableColumnFilters.some((f) => f.id === "id");
      if (hasIdFilter) {
        setTableColumnFilters([]);
        setIsImplicitFilterApplied(true);
      }
    }
    // Update ref for next render
    prevParentIdRef.current = parentId || undefined;
  }, [parentId, setTableColumnFilters, setIsImplicitFilterApplied, tableColumnFilters]);

  /**
   * Sync implicit filter state with toolbar context (drives the funnel's pressed/active visual).
   * Uses the same effective value as the datasource (state ?? metadata default) so the button
   * never disagrees with what is actually being filtered; `|| hasIdFilter` only adds the
   * "restricted to a linked record" indicator and is NOT persisted to saved views (ETP-4381).
   */
  useEffect(() => {
    const hasIdFilter = tableColumnFilters.some((f) => f.id === "id");
    const isFiltered = (isImplicitFilterApplied ?? initialIsFilterApplied) || hasIdFilter || Boolean(linkCriteria);
    setToolbarFilterApplied(isFiltered);
  }, [isImplicitFilterApplied, initialIsFilterApplied, tableColumnFilters, linkCriteria, setToolbarFilterApplied]);

  /** Clear advanced column filters when table filters are cleared */
  useEffect(() => {
    // If tableColumnFilters is empty (cleared externally), clear advanced column filters as well
    if (tableColumnFilters.length === 0) {
      const hasActiveAdvancedFilters = advancedColumnFilters.some((filter) => filter.selectedOptions.length > 0);

      if (hasActiveAdvancedFilters) {
        // Clear all selected options in advanced filters to sync with MRT state
        setColumnFilters((prev) =>
          prev.map((filter) => ({
            ...filter,
            selectedOptions: [],
          }))
        );
      }
    }
  }, [tableColumnFilters, advancedColumnFilters, setColumnFilters]);

  const refetch = useCallback(
    async (options?: { silent?: boolean }) => {
      const isSilent = options?.silent === true;

      if (shouldUseTreeMode) {
        const currentExpanded = (expandedRef.current || {}) as Record<string, boolean>;
        const expandedKeys = Object.keys(currentExpanded).filter((k) => currentExpanded[k]);
        const expandedSet = new Set(expandedKeys);

        if (!isSilent) {
          setLoadedNodes((prev) => {
            const next = new Set<string>();
            for (const key of prev) if (expandedSet.has(key)) next.add(key);
            return next;
          });
          setChildrenData((prev) => {
            const next = new Map<string, EntityData[]>();
            for (const [key, value] of prev.entries()) if (expandedSet.has(key)) next.set(key, value);
            return next;
          });
        }

        await datasourceRefetch({ silent: isSilent });

        if (expandedKeys.length > 0) {
          await Promise.all(expandedKeys.map((id) => loadChildNodes(id, true)));
        }
      } else {
        await datasourceRefetch({ silent: isSilent });
      }
    },
    [shouldUseTreeMode, datasourceRefetch, loadChildNodes, setLoadedNodes, setChildrenData]
  );

  // Handle tree mode changes
  useEffect(() => {
    // Skip the first render to avoid unnecessary refetch on mount
    if (prevShouldUseTreeMode !== null && prevShouldUseTreeMode !== shouldUseTreeMode) {
      if (!shouldUseTreeMode) {
        setExpanded({});
        setLoadedNodes(new Set());
        setChildrenData(new Map());
        setFlattenedRecords([]);
      }
      refetch();
    }
    setPrevShouldUseTreeMode(shouldUseTreeMode);
  }, [shouldUseTreeMode, prevShouldUseTreeMode, refetch]);

  // Update flattened records when tree data changes.
  // Non-tree mode reads `records` directly (see displayRecords), so no sync needed there.
  useEffect(() => {
    if (shouldUseTreeMode) {
      const flattened = buildFlattenedRecords(records, expanded, childrenData);
      setFlattenedRecords(flattened);
    }
  }, [records, expanded, childrenData, shouldUseTreeMode, buildFlattenedRecords]);

  // Initialize column visibility and default sorting in a single effect so React 18 batches
  // both setState calls into one re-render instead of two.
  useEffect(() => {
    const visNeedsInit = isEmptyObject(tableColumnVisibility);
    const sortNeedsInit = tableColumnSorting.length === 0;

    if (!visNeedsInit && !sortNeedsInit) return;

    if (visNeedsInit && tab.fields) {
      const initialVisibility: MRT_VisibilityState = {};
      for (const field of Object.values(tab.fields)) {
        if (field.showInGridView !== undefined && field.name) {
          initialVisibility[field.name] = field.showInGridView;
        }
      }
      setTableColumnVisibility(initialVisibility);
    }

    if (sortNeedsInit && tab.fields) {
      // Only the default sorts on a grid field show the indicator; the rest are only sent to the server
      const indicatorSorts = getIndicatorSorts(defaultSorts, Object.values(tab.fields));
      if (indicatorSorts.length > 0) {
        setTableColumnSorting(indicatorSorts.map((sort) => ({ id: sort.id, desc: sort.desc })));
      }
    }
  }, [
    tab.fields,
    tableColumnVisibility,
    tableColumnSorting.length,
    setTableColumnVisibility,
    setTableColumnSorting,
    defaultSorts,
  ]);

  // Apply quick filter from context menu
  const applyQuickFilter = useCallback(
    async (columnId: string, filterId: string, filterValue: string | number, filterLabel: string) => {
      const column = baseColumns.find((col) => col.columnName === columnId || col.id === columnId);
      if (!column) {
        return;
      }

      const filterOption: FilterOption = {
        id: filterId,
        label: filterLabel,
        value: String(filterValue),
      };

      const existingFilter = advancedColumnFilters.find((f) => f.id === columnId);
      const optionExists = existingFilter?.availableOptions.some((opt) => opt.id === filterOption.id);
      const isBooleanOrYesNo = column.type === "boolean" || column.column?._identifier === "YesNo";

      // For boolean/YesNo columns, create the filter entry if it doesn't exist
      if (isBooleanOrYesNo && !existingFilter) {
        const booleanOptions: FilterOption[] = [
          { id: "true", label: "Yes", value: "true" },
          { id: "false", label: "No", value: "false" },
        ];

        const newFilter: ColumnFilterState = {
          id: columnId,
          selectedOptions: [filterOption],
          isMultiSelect: true,
          availableOptions: booleanOptions,
          loading: false,
        };

        setColumnFilters((prev) => [...prev, newFilter]);

        const mrtFilter = {
          id: columnId,
          value: [filterOption.value],
        };
        setTableColumnFilters((prev) => {
          const filtered = prev.filter((f) => f.id !== columnId);
          return [...filtered, mrtFilter];
        });

        onColumnFilter?.(columnId, [filterOption]);
        return;
      }

      // For TableDir columns, ensure the option is available in the dropdown
      if (ColumnFilterUtils.isTableDirColumn(column) && !optionExists) {
        const existingOptions = existingFilter?.availableOptions || [];
        setFilterOptions(columnId, [...existingOptions, filterOption], false, false);
      }

      // For text/date columns (primitives), use handleDateTextFilterChange to store as string
      // This ensures TextFilter receives the value correctly
      const isTextOrDateColumn =
        !isBooleanOrYesNo && !ColumnFilterUtils.isTableDirColumn(column) && !ColumnFilterUtils.isSelectColumn(column);
      if (isTextOrDateColumn) {
        handleDateTextFilterChange(column.columnName || columnId, String(filterValue));
      } else {
        // For dropdown filters (boolean, TableDir, Select), use handleColumnFilterChange
        await handleColumnFilterChange(columnId, [filterOption]);
      }
    },
    [
      baseColumns,
      handleColumnFilterChange,
      handleDateTextFilterChange,
      setFilterOptions,
      advancedColumnFilters,
      setColumnFilters,
      setTableColumnFilters,
      onColumnFilter,
    ]
  );

  // Fetch summary data
  const fetchSummary = useCallback(
    async (summaries: Record<string, string>): Promise<Record<string, number | string> | null> => {
      if (Object.keys(summaries).length === 0) return null;

      const { summaryRequest, columnMapping } = mapSummariesToBackend(summaries, baseColumns);
      if (Object.keys(summaryRequest).length === 0) return null;

      const combinedCriteria = getSummaryCriteria(query, tableColumnFilters, baseColumns);
      const {
        sortBy: _sortBy,
        pageSize: _pageSize,
        [ORDER_BY_PARAM]: _orderBy,
        ...cleanQuery
      } = withOwnRecordContext(query);

      const summaryQuery = {
        ...cleanQuery,
        criteria: combinedCriteria,
        _summary: JSON.stringify(summaryRequest),
        _noCount: true,
        _startRow: 0,
        _endRow: 1,
        _operationType: "fetch",
        _textMatchStyle: "substring",
        _noActiveFilter: false,
        _className: "OBViewDataSource",
        Constants_FIELDSEPARATOR: "$",
        Constants_IDENTIFIER: "_identifier",
        operator: "and",
        _constructor: "AdvancedCriteria",
      };

      try {
        const { datasource } = await import("@workspaceui/api-client/src/api/datasource");
        const response = (await datasource.get(treeEntity, summaryQuery)) as {
          ok: boolean;
          data: { response?: { data?: Record<string, unknown>[] } };
        };

        const firstResult = response.ok ? (response.data?.response?.data?.[0] as Record<string, unknown>) : null;
        if (!firstResult) return null;

        const results: Record<string, number | string> = {};
        for (const [backendName, originalId] of Object.entries(columnMapping)) {
          if (firstResult[backendName] !== undefined) {
            results[originalId] = firstResult[backendName] as number | string;
          }
        }
        return results;
      } catch (error) {
        console.error("Exception fetching summary:", error);
        return null;
      }
    },
    [query, withOwnRecordContext, treeEntity, baseColumns, tableColumnFilters]
  );

  return {
    // Data
    displayRecords,
    records,
    columns: baseColumns,

    // State
    expanded,
    // A held parent change, or the wait for the initial view, shows as loading, like the fetch that follows it.
    loading: loading || isParentPending || isInitialViewPending || isParentRecordPending,
    error: error || null,

    // Tree mode
    shouldUseTreeMode,
    treeEntity,
    referencedTableId: treeMetadata.referencedTableId,
    canMoveTreeNodes: treeMetadata.canMoveNodes,

    // Handlers
    handleMRTColumnFiltersChange,
    handleMRTColumnVisibilityChange,
    handleMRTSortingChange,
    handleColumnFilterChange,
    handleDateTextFilterChange,
    handleLoadFilterOptions,
    handleLoadMoreFilterOptions,
    handleMRTColumnOrderChange,
    handleMRTExpandChange,

    // Actions
    toggleImplicitFilters: handleToggleImplicitFilters,
    fetchMore,
    refetch,
    removeRecordLocally,
    updateRecordLocally,
    addRecordLocally,
    applyQuickFilter,
    isImplicitFilterApplied: isImplicitFilterApplied ?? initialIsFilterApplied,
    tableColumnFilters,
    tableColumnVisibility,
    fetchSummary,
    hasMoreRecords,
    getRequestParams,
    defaultSorts,
  };
};
