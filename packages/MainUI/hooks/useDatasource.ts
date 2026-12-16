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

import { logger } from "@/utils/logger";
import { datasource } from "@workspaceui/api-client/src/api/datasource";
import type {
  Column,
  DatasourceOptions,
  EntityData,
  MRT_ColumnFiltersState,
} from "@workspaceui/api-client/src/api/types";
import { LegacyColumnFilterUtils, SearchUtils } from "@workspaceui/api-client/src/utils/search-utils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTooManyNodesResponse } from "@/utils/table/treeMode";
import { getPageRange, mergeFetchedPage, readFetchedPage } from "@/utils/table/datasourcePaging";

const loadData = async (
  entity: string,
  firstRow: number,
  pageSize: number,
  params: DatasourceOptions,
  treeOptions?: {
    isTreeMode: boolean;
    windowId?: string;
    tabId?: string;
    referencedTableId?: string;
    parentId?: string | number;
  },
  _isFiltering = false
) => {
  const safePageSize = pageSize ?? 1000;
  const { startRow, endRow } = getPageRange(firstRow, pageSize);

  const processedParams = {
    ...params,
    _textMatchStyle: "substring",
    startRow,
    endRow,
    pageSize: safePageSize,
  };

  if (treeOptions?.isTreeMode) {
    const parentIdCriteria = {
      fieldName: "parentId",
      operator: "equals",
      value: String(treeOptions.parentId ?? -1),
    };

    // Ensure criteria is an array before spreading. params.criteria can be a
    // single object (not an array) when the caller collapses allCriteria[0]
    // for a single-criterion case — spreading a plain object throws "not iterable".
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawCriteria = params.criteria as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let currentCriteria: any[];
    if (Array.isArray(rawCriteria)) {
      currentCriteria = rawCriteria;
    } else {
      currentCriteria = rawCriteria ? [rawCriteria] : [];
    }
    processedParams.criteria = [...currentCriteria, parentIdCriteria];

    if (treeOptions.tabId) {
      processedParams.tabId = treeOptions.tabId;
    }
    if (treeOptions.windowId) {
      processedParams.windowId = treeOptions.windowId;
    }
    if (treeOptions.referencedTableId) {
      processedParams.referencedTableId = treeOptions.referencedTableId;
    }
  }

  const result = await datasource.get(entity, processedParams);

  return result;
};

const defaultParams: DatasourceOptions = {
  pageSize: 1000,
};

const EMPTY_FILTERS: MRT_ColumnFiltersState = [];

export type UseDatasourceOptions = {
  entity: string;
  params?: DatasourceOptions;
  searchQuery?: string;
  columns?: Column[];
  skip?: boolean;
  treeOptions?: {
    isTreeMode: boolean;
    windowId?: string;
    tabId?: string;
    referencedTableId?: string;
    parentId?: string | number;
  };
  activeColumnFilters?: MRT_ColumnFiltersState;
  isImplicitFilterApplied?: boolean;
  /**
   * Optional override for the refetch-trigger key. When provided, after the
   * first successful fetch the hook only refetches automatically when this
   * string changes; every request (automatic, paginated or an explicit
   * `refetch`) still sends the latest `params`. Use to fold rapidly-changing context into
   * the payload (e.g. payscript-driven form values) without triggering a
   * refetch on every change. Until the first fetch completes (`loaded`),
   * the hook falls back to hashing the full `params` so initialization
   * updates (e.g. onLoad populating form values) still re-trigger the
   * pending fetch and make the initial request payload complete.
   */
  refetchKey?: string;
  /**
   * When an `id` column filter is present, the request normally sets
   * `directNavigation: true` so Classic returns the page positioned on the record
   * (used to place the grid behind an open form). In grid mode we instead want the
   * `id` filter to HARD-filter to exactly that record (e.g. reconstructed ancestor
   * tabs after a linked-item navigation). Pass `false` to disable directNavigation
   * so the retained `id` criterion filters to a single row. Defaults to `true`.
   */
  enableDirectNavigation?: boolean;
  /**
   * Adds to every request what it must carry but must not trigger a fetch, read when the request is sent (the
   * context of the record selected in the grid's own tab, as classic `getContextInfo`). Also applied to
   * `getRequestParams`, so other requests asking for the same records send it too.
   */
  withRequestContext?: (params: DatasourceOptions) => DatasourceOptions;
};

/** The `criteria` request param: omitted when empty, a single criterion unwrapped. */
function criteriaParam(criteria: unknown[]): { criteria?: unknown } {
  if (criteria.length === 0) {
    return {};
  }
  return { criteria: criteria.length === 1 ? criteria[0] : criteria };
}

/** Values besides the caller params that shape a datasource request. */
interface QueryContext {
  searchQuery?: string;
  columns?: Column[];
  columnFilterCriteria: unknown[];
  idColumnFilter?: { value?: unknown };
  hasIdColumn: boolean;
  isImplicitFilterApplied?: boolean;
  enableDirectNavigation?: boolean;
}

/**
 * Builds the datasource request params: the caller params plus the search, column filter
 * and id-navigation criteria.
 */
function buildQueryParams(baseParams: DatasourceOptions, context: QueryContext): DatasourceOptions {
  const {
    searchQuery,
    columns,
    columnFilterCriteria,
    idColumnFilter,
    hasIdColumn,
    isImplicitFilterApplied,
    enableDirectNavigation,
  } = context;
  const rawCriteria = baseParams.criteria;
  const baseCriteria = [rawCriteria].flat().filter(Boolean);
  const searchCriteriaArray: unknown[] =
    searchQuery && columns ? SearchUtils.createSearchCriteria(columns, searchQuery) : [];

  let allCriteria: unknown[] = [...baseCriteria];

  if (searchCriteriaArray.length > 0) {
    allCriteria = [...allCriteria, ...searchCriteriaArray];
  }

  if (columnFilterCriteria.length > 0) {
    allCriteria = [...allCriteria, ...columnFilterCriteria];
  }

  // A real Column for "id" means createColumnFilterCriteria above already resolved
  // this filter correctly (via filterFieldName) — don't also inject a raw equality
  // on top of it, and don't treat it as an id-navigation filter below.
  const missingIdColumn = Boolean(idColumnFilter) && !hasIdColumn;
  if (missingIdColumn) {
    allCriteria = [...allCriteria, { fieldName: "id", operator: "equals", value: idColumnFilter?.value }];
  }
  const hasIdFilter = missingIdColumn;
  // Only position-navigate when enabled (form mode). In grid mode the retained
  // `id` criterion (added above) hard-filters to the single record instead.
  const idParams =
    hasIdFilter && enableDirectNavigation ? { targetRecordId: idColumnFilter?.value, directNavigation: true } : {};

  const finalParams = {
    ...baseParams,
    ...idParams,
    ...criteriaParam(allCriteria),
    isImplicitFilterApplied: isImplicitFilterApplied,
    noActiveFilter: true,
  };

  return finalParams as DatasourceOptions;
}

export function useDatasource({
  entity,
  params = defaultParams,
  columns,
  searchQuery,
  skip,
  treeOptions,
  activeColumnFilters = EMPTY_FILTERS,
  isImplicitFilterApplied = false,
  refetchKey,
  enableDirectNavigation = true,
  withRequestContext,
}: UseDatasourceOptions) {
  // Detect if user is filtering (search or column filters)
  const isFiltering = useMemo(() => {
    return (!!searchQuery && searchQuery.trim().length > 0) || (activeColumnFilters && activeColumnFilters.length > 0);
  }, [searchQuery, activeColumnFilters]);

  const [loading, setLoading] = useState(!skip);
  // When the grid stops skipping (its parent got a record, or its initial view is applied) the first load is due:
  // it shows as loading from that very render, not only once the fetch effect runs. In between, a render with
  // no rows, `loading` false and `hasMoreRecords` true would ask for a next page before the first one.
  const [wasSkipped, setWasSkipped] = useState(skip);
  if (wasSkipped !== skip) {
    setWasSkipped(skip);
    if (!skip) setLoading(true);
  }
  const [loaded, setLoaded] = useState(false);
  // Distinct from `loaded` — that one is also flipped true while `skip` is
  // active so consumers don't show a spinner during the skip phase. This flag
  // tracks "has a real fetch completed yet?" and is used by the `refetchKey`
  // opt-in to know when it's safe to lock the refetch trigger to the narrow
  // key (vs. the full params hash, which is used during initialization so
  // onLoad-populated form values can still re-trigger the pending fetch).
  const [hasFirstFetchCompleted, setHasFirstFetchCompleted] = useState(false);
  const [records, setRecords] = useState<EntityData[]>([]);
  const [error, setError] = useState<Error | undefined>(undefined);
  // The tree datasource answered that the request returns more nodes than TreeDatasourceFetchLimit
  const [isTreeLimitExceeded, setIsTreeLimitExceeded] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(params.pageSize ?? defaultParams.pageSize);
  const [hasMoreRecords, setHasMoreRecords] = useState(true);
  const fetchInProgressRef = useRef(false);
  // Tracks whether at least one successful fetch has completed. Used to skip
  // redundant re-fetches triggered by initialization effects in useTableData
  // (e.g. setTableColumnSorting, setTableColumnVisibility) that re-run this
  // effect even when the query params haven't changed.
  const dataLoadedRef = useRef(false);
  // Tracks the previous "query identity" (everything except page) to detect
  // filter/entity changes. When the query changes while page > 1 we fetch
  // page 1 directly and guard against the re-run caused by setPage(1).
  const prevQueryKeyRef = useRef("");
  const skipPageResetFetchRef = useRef(false);
  // When a fetch is requested while another is already in flight (e.g. a default
  // saved-view's filters land in the store just after the initial unfiltered fetch
  // started), we remember the requested page here and re-run the fetch once the
  // in-flight one settles. Without this the guarded-out fetch is silently dropped
  // and never retried, leaving the grid showing unfiltered records until a manual
  // refresh. `fetchDataRef` always points at the latest fetchData closure so the
  // retry uses the current queryParams, not the stale in-flight one.
  const pendingFetchRef = useRef<number | null>(null);
  const fetchDataRef = useRef<((targetPage?: number) => Promise<void>) | null>(null);
  // Server rows loaded so far: the next page starts right after them, as in the Classic grid. It is not derived
  // from the page number because Classic answers pageSize + 1 rows (inclusive `_endRow`).
  const nextStartRowRef = useRef(0);
  // Latest rows, read by removeRecordLocally outside the state updater
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const removeRecordLocally = useCallback((recordId: string) => {
    // A record deleted from the loaded rows moves the next server rows up by one
    const removed = recordsRef.current.find((record) => String(record.id) === recordId);
    if (removed && !removed._locallyAdded && nextStartRowRef.current > 0) {
      nextStartRowRef.current -= 1;
    }
    setRecords((prevRecords) => prevRecords.filter((record) => String(record.id) !== recordId));
  }, []);

  // Update a specific record in-place by ID
  const updateRecordLocally = useCallback((recordId: string, updatedRecord: EntityData) => {
    setRecords((prevRecords) => prevRecords.map((record) => (String(record.id) === recordId ? updatedRecord : record)));
  }, []);

  // Add a new record at the beginning of the array
  const addRecordLocally = useCallback((newRecord: EntityData) => {
    setRecords((prevRecords) => [newRecord, ...prevRecords]);
  }, []);

  const fetchMore = useCallback(() => {
    setPage((prev) => prev + 1);
  }, []);

  const changePageSize = useCallback((size: number) => {
    setPageSize(size);
  }, []);

  // Sync pageSize with params
  useEffect(() => {
    if (params.pageSize && params.pageSize !== pageSize) {
      setPageSize(params.pageSize);
    }
  }, [params.pageSize, pageSize]);

  // Each request uses the page size of the current params (e.g. the tree fetch limit once the tab shows a tree):
  // the state above only catches up in an effect, after a request with the previous size was already sent.
  const requestPageSize = params.pageSize || pageSize;

  const reinit = useCallback(() => {
    setRecords([]);
    setPage(1);
    setHasMoreRecords(true);
    dataLoadedRef.current = false;
    nextStartRowRef.current = 0;
  }, []);

  // The MRT filter id `"id"` does NOT always mean "the entity's raw primary key
  // column" — some grids (e.g. WindowReferenceGrid's generic Order/Invoice
  // reference column) legitimately have a real `Column` whose `id` happens to be
  // `"id"` but whose actual queryable field (`filterFieldName`) is something else
  // entirely (e.g. a text reference). For those, createColumnFilterCriteria below
  // already resolves the filter correctly and must be left alone. Only fall back to
  // a raw `id` equality (further down) when NO such Column exists — e.g. reconstructed
  // ancestor tabs from a linked-item navigation, whose primary key is virtually never
  // a real AD_Field/column, so the lookup below would otherwise silently drop it.
  const idColumnFilter = useMemo(() => activeColumnFilters.find((f) => f.id === "id"), [activeColumnFilters]);
  const hasIdColumn = useMemo(
    () => (columns ?? []).some((col) => col.id === "id" || col.columnName === "id"),
    [columns]
  );

  const columnFilterCriteria = useMemo(() => {
    if (!columns || !activeColumnFilters.length) {
      return [];
    }
    return LegacyColumnFilterUtils.createColumnFilterCriteria(activeColumnFilters, columns);
  }, [activeColumnFilters, columns]);

  // Memoize treeOptions to prevent unnecessary reference changes
  const memoizedTreeOptions = useMemo(
    () => treeOptions,
    [
      treeOptions?.isTreeMode,
      treeOptions?.windowId,
      treeOptions?.tabId,
      treeOptions?.referencedTableId,
      treeOptions?.parentId,
    ]
  );

  // Stabilize params to prevent unnecessary fetches.
  // Until the first real fetch completes (`hasFirstFetchCompleted === false`),
  // use the full JSON.stringify of `params` so initialization-time mutations
  // (e.g. onLoad populating form values that get folded into the request
  // body) correctly re-trigger the pending fetch and produce a complete
  // initial request. After the first fetch settles, if the caller provided
  // a `refetchKey`, honor it: only re-trigger when that key changes
  // (filter/sort/etc.), ignoring rapidly-changing context like
  // payscript-driven form scalars.
  // `params` keeps its identity between renders unless the caller rebuilds it, so the serialized key is only
  // recomputed then, not on every render of every mounted grid.
  const paramsKey = useMemo(() => JSON.stringify(params), [params]);
  const stableParamsTriggerKey = !hasFirstFetchCompleted || refetchKey === undefined ? paramsKey : refetchKey;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableParams = useMemo(() => params, [stableParamsTriggerKey]);

  const queryContext: QueryContext = {
    searchQuery,
    columns,
    columnFilterCriteria,
    idColumnFilter,
    hasIdColumn,
    isImplicitFilterApplied,
    enableDirectNavigation,
  };

  // Decides WHEN to fetch: the effect below re-fires when this changes, which (with a
  // `refetchKey`) ignores rapidly-changing form values after the first fetch.
  const queryParams = useMemo(
    () => buildQueryParams(stableParams, queryContext),
    // queryContext is rebuilt every render; its members are the real dependencies.
    // activeColumnFilters is intentionally omitted: it's already captured by
    // columnFilterCriteria and idColumnFilter, both listed here and changing
    // whenever filters do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      stableParams,
      searchQuery,
      columns,
      columnFilterCriteria,
      idColumnFilter,
      hasIdColumn,
      isImplicitFilterApplied,
      enableDirectNavigation,
    ]
  );

  // Decides WHAT to send: every request carries the latest `params`, also when an explicit
  // refetch (e.g. a process script invalidating its grid after a parameter change) runs
  // while `refetchKey` is unchanged. Classic Pick & Execute grids read the parameter values
  // on every request too.
  const requestParamsRef = useRef(queryParams);
  requestParamsRef.current = stableParams === params ? queryParams : buildQueryParams(params, queryContext);
  // Read when a request is sent, never part of what decides when to fetch
  const withRequestContextRef = useRef(withRequestContext);
  withRequestContextRef.current = withRequestContext;
  const readRequestParams = useCallback((): DatasourceOptions => {
    const addContext = withRequestContextRef.current;
    return addContext ? addContext(requestParamsRef.current) : requestParamsRef.current;
  }, []);

  // queryParams is kept as a dependency although the body reads requestParamsRef: it is what
  // makes fetchData (and the effect that calls it) change when a refetch is due.
  // biome-ignore lint/correctness/useExhaustiveDependencies: queryParams marks when to refetch
  const fetchData = useCallback(
    async (targetPage: number = page) => {
      // Prevent duplicate fetches. If another fetch is already running, remember
      // this request so it runs once the in-flight fetch settles (see finally) —
      // otherwise a query change arriving mid-flight is dropped and never retried.
      if (fetchInProgressRef.current) {
        pendingFetchRef.current = targetPage;
        return;
      }

      fetchInProgressRef.current = true;
      const safePageSize = requestPageSize ?? 1000;
      const startRow = targetPage === 1 ? 0 : nextStartRowRef.current;

      try {
        const { ok, data } = (await loadData(
          entity,
          startRow,
          safePageSize,
          readRequestParams(),
          memoizedTreeOptions,
          isFiltering
        )) as {
          ok: boolean;
          data: { response?: { data: EntityData[]; startRow?: number } } | null;
        };

        if (!ok || !data?.response?.data) {
          // An empty answer has no text to show: the error without message makes the grid show the generic one
          throw data || new Error();
        }
        // A page-1 fetch is already waiting for this one to settle (the query changed, e.g. another parent
        // record was selected): these rows belong to the previous query. Applying them would flash them on screen
        // until the next response replaces them, so they are dropped and the queued fetch runs right after.
        if (pendingFetchRef.current === 1) {
          return;
        }
        setIsTreeLimitExceeded(isTooManyNodesResponse(data));
        // null when the page after the last record came out empty and Classic answered the first rows again
        const fetchedPage = readFetchedPage(startRow, safePageSize, data.response);
        setHasMoreRecords(fetchedPage?.hasMore ?? false);
        if (fetchedPage) {
          nextStartRowRef.current = fetchedPage.nextStartRow;
          // Page-1 replace (default and search refetches) keeps the `_locallyAdded` rows of Pick & Execute
          // input grids, which survive refetches triggered by unrelated param changes.
          const appendsPage = targetPage !== 1 && !searchQuery;
          setRecords((prev) => mergeFetchedPage(prev, fetchedPage.rows, appendsPage));
        }
        setLoaded(true);
        setHasFirstFetchCompleted(true);
        dataLoadedRef.current = true;
      } catch (e) {
        logger.warn(e);

        // Same as above: the failure of a superseded request is not the user's to see
        if (pendingFetchRef.current === 1) {
          return;
        }
        // As in Classic, a failed load never changes the implicit filter: the next refresh asks for the same records
        setError(e as Error);
      } finally {
        // Keep the loading state while a queued fetch is about to run, so the grid does not flash empty
        if (pendingFetchRef.current === null) {
          setLoading(false);
        }
        fetchInProgressRef.current = false;
        // If a fetch was requested while this one was in flight, run it now with
        // the latest closure (current request params), so the most recent query wins.
        if (pendingFetchRef.current !== null) {
          const nextPage = pendingFetchRef.current;
          pendingFetchRef.current = null;
          fetchDataRef.current?.(nextPage);
        }
      }
    },
    [entity, page, requestPageSize, queryParams, memoizedTreeOptions, searchQuery, readRequestParams]
  );

  // Keep a stable pointer to the latest fetchData so the retry in fetchData's
  // finally block runs against the current queryParams, not a stale closure.
  fetchDataRef.current = fetchData;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (skip) {
      setRecords([]);
      setPage(1);
      setHasMoreRecords(true);
      setLoaded(true);
      // The failure belongs to a query that is no longer asked for (e.g. another parent record)
      setError(undefined);
      return;
    }

    // When a filter/entity change causes page to reset to 1 inside this effect,
    // React will re-run the effect with the new page value. Skip that extra run
    // to avoid a redundant network request.
    if (skipPageResetFetchRef.current) {
      skipPageResetFetchRef.current = false;
      return;
    }

    // Compute a key that represents "what data" we want, independent of page.
    // activeColumnFilters and searchQuery are already baked into queryParams so
    // they don't need to be listed separately in the dependency array.
    const queryKey = `${entity}|${requestPageSize}|${JSON.stringify(queryParams)}|${JSON.stringify(memoizedTreeOptions)}|${String(isImplicitFilterApplied)}`;
    const queryChanged = queryKey !== prevQueryKeyRef.current;
    prevQueryKeyRef.current = queryKey;

    // The first load of this same query is already on its way: a re-run (a dependency rebuilt with the same
    // content) must not queue it again, or the grid loads twice.
    if (!queryChanged && page === 1 && !dataLoadedRef.current && fetchInProgressRef.current) {
      return;
    }

    setError(undefined);

    if (queryChanged && page !== 1) {
      // Query (filters/search/entity) changed while on a page > 1.
      // Fetch page 1 directly instead of first fetching the wrong page and then
      // resetting — this replaces the old two-request pattern with one correct request.
      setLoading(true);
      skipPageResetFetchRef.current = true;
      setPage(1);
      setHasMoreRecords(true);
      fetchData(1);
    } else if (queryChanged || page > 1 || !dataLoadedRef.current) {
      // Fetch when: query changed on page 1, loading more pages, or initial load.
      // Skip when: initialization effects re-run this effect with the same query on
      // page 1 and data is already loaded — avoids redundant loading-state flashes.
      setLoading(true);
      fetchData();
    }
  }, [entity, page, requestPageSize, queryParams, skip, memoizedTreeOptions, isImplicitFilterApplied]);

  const refetch = useCallback(
    async (options?: { silent?: boolean }) => {
      const isSilent = options?.silent === true;

      // Always bypass the response cache on an explicit refetch (e.g. after a
      // process completes) so the updated record state is always fetched fresh.
      datasource.clearCacheForEntity(entity);

      if (!isSilent) {
        reinit();
        setLoading(true);
      } else {
        setPage(1);
        setHasMoreRecords(true);
        // Notice we don't setLoading(true) for silent refetches
      }

      setError(undefined);

      await fetchData(1);
    },
    [reinit, fetchData, entity]
  );

  /**
   * Params of the current query, as the grid sends them (criteria, sort, implicit filter and
   * context) but without paging. Lets other requests, such as the CSV export, ask for exactly
   * the records the grid shows.
   */
  const getRequestParams = readRequestParams;

  return {
    loading,
    error,
    fetchMore,
    changePageSize,
    records,
    loaded,
    hasFirstFetchCompleted,
    activeColumnFilters,
    removeRecordLocally,
    updateRecordLocally,
    addRecordLocally,
    refetch,
    hasMoreRecords,
    getRequestParams,
    isTreeLimitExceeded,
  };
}
