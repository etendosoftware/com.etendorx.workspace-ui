/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, WITHOUT WARRANTY OF ANY KIND,
 * SOFTWARE OR OTHERWISE, INCLUDING WITHOUT LIMITATION, ANY WARRANTY OF ANY
 * KIND, either express or implied. See the License for the specific language
 * governing rights and limitations under the License.
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { useEffect } from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useDatasource } from "../useDatasource";
import { datasource } from "@workspaceui/api-client/src/api/datasource";
import type { Column, MRT_ColumnFiltersState } from "@workspaceui/api-client/src/api/types";

// Mocks
jest.mock("@workspaceui/api-client/src/api/datasource", () => ({
  datasource: {
    get: jest.fn(),
    clearCacheForEntity: jest.fn(),
  },
}));
jest.mock("@/utils/logger");
jest.mock("@workspaceui/api-client/src/utils/search-utils", () => ({
  LegacyColumnFilterUtils: { createColumnFilterCriteria: jest.fn(() => []) },
  SearchUtils: { createSearchCriteria: jest.fn(() => []) },
}));

describe("useDatasource hook", () => {
  const mockEntity = "Order";
  const mockRecords = [{ id: "1", name: "Order 1" }];

  beforeEach(() => {
    jest.clearAllMocks();
    (datasource.get as jest.Mock).mockResolvedValue({
      ok: true,
      data: { response: { data: mockRecords } },
    });
  });

  it("should fetch data on mount", async () => {
    const { result } = renderHook(() => useDatasource({ entity: mockEntity }));

    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(datasource.get).toHaveBeenCalledWith(mockEntity, expect.any(Object));
    expect(result.current.records).toEqual(mockRecords);
  });

  it("retries a fetch requested while another was in flight (default-view filter race)", async () => {
    // Make filter criteria reflect the active filters so changing them changes queryParams.
    const { LegacyColumnFilterUtils } = require("@workspaceui/api-client/src/utils/search-utils");
    (LegacyColumnFilterUtils.createColumnFilterCriteria as jest.Mock).mockImplementation(
      (filters: MRT_ColumnFiltersState) =>
        (filters ?? []).map((f) => ({ fieldName: f.id, operator: "equals", value: f.value }))
    );

    // The initial (unfiltered) fetch stays in flight until we resolve it manually.
    let resolveFirst: (v: unknown) => void = () => {};
    const firstPromise = new Promise((res) => {
      resolveFirst = res;
    });
    (datasource.get as jest.Mock)
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValue({ ok: true, data: { response: { data: mockRecords } } });

    const columns = [{ id: "name", columnName: "name", accessorKey: "name" }] as unknown as Column[];
    const { rerender } = renderHook(
      ({ filters }: { filters: MRT_ColumnFiltersState }) =>
        useDatasource({ entity: mockEntity, columns, activeColumnFilters: filters }),
      { initialProps: { filters: [] as MRT_ColumnFiltersState } }
    );

    // Initial fetch fired and is still in flight.
    await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(1));

    // Default-view filters land WHILE the initial fetch is in flight.
    rerender({ filters: [{ id: "name", value: "Order 1" }] });

    // That filtered fetch is guarded out (a fetch is in progress) — queued, not sent yet.
    expect(datasource.get).toHaveBeenCalledTimes(1);

    // The initial fetch settles -> the queued filtered fetch must run automatically.
    await act(async () => {
      resolveFirst({ ok: true, data: { response: { data: mockRecords } } });
      await firstPromise;
    });

    await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(2));

    // The retried request carried the filter criteria (the whole point of the fix).
    const secondCallParams = (datasource.get as jest.Mock).mock.calls[1][1];
    expect(JSON.stringify(secondCallParams)).toContain("Order 1");
  });

  describe("first load after skipping", () => {
    interface SkipProps {
      skip: boolean;
      pageSize: number;
    }

    /** Renders the hook skipped, recording the `loading` of every committed render (a discarded one never shows). */
    const renderSkipped = (pageSize: number) => {
      const loadingEveryRender: boolean[] = [];
      const hook = renderHook(
        ({ skip, pageSize: size }: SkipProps) => {
          const value = useDatasource({ entity: mockEntity, skip, params: { pageSize: size } });
          useEffect(() => {
            loadingEveryRender.push(value.loading);
          });
          return value;
        },
        { initialProps: { skip: true, pageSize } }
      );
      return { ...hook, loadingEveryRender };
    };

    it("shows as loading from the render that stops skipping, before the fetch effect runs", async () => {
      const { result, rerender, loadingEveryRender } = renderSkipped(100);
      expect(result.current.loading).toBe(false);

      loadingEveryRender.length = 0;
      rerender({ skip: false, pageSize: 100 });

      expect(loadingEveryRender[0]).toBe(true);
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(datasource.get).toHaveBeenCalledTimes(1);
    });

    it("asks for the page size the params have when it stops skipping, in a single request", async () => {
      const { result, rerender } = renderSkipped(100);

      // e.g. the default view switched the tab to a tree, whose page size is the tree fetch limit
      rerender({ skip: false, pageSize: 200 });
      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(datasource.get).toHaveBeenCalledTimes(1);
      expect((datasource.get as jest.Mock).mock.calls[0][1]).toEqual(expect.objectContaining({ pageSize: 200 }));
    });
  });

  it("exposes the params of the current query without paging", async () => {
    const { LegacyColumnFilterUtils } = require("@workspaceui/api-client/src/utils/search-utils");
    const filterCriterion = { fieldName: "businessPartner", operator: "equals", value: "BP1" };
    (LegacyColumnFilterUtils.createColumnFilterCriteria as jest.Mock).mockReturnValueOnce([filterCriterion]);
    const columns = [{ id: "businessPartner", columnName: "businessPartner" }] as unknown as Column[];
    const filters = [{ id: "businessPartner", value: "BP1" }] as MRT_ColumnFiltersState;

    const { result } = renderHook(() =>
      useDatasource({
        entity: mockEntity,
        params: { sortBy: "-orderDate", pageSize: 100 },
        columns,
        activeColumnFilters: filters,
        isImplicitFilterApplied: true,
      })
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    const params = result.current.getRequestParams();
    expect(params.criteria).toEqual(filterCriterion);
    expect(params.sortBy).toBe("-orderDate");
    expect(params.isImplicitFilterApplied).toBe(true);
    expect(params).not.toHaveProperty("startRow");
  });

  it("drops the rows of a request that a newer query superseded while it was in flight", async () => {
    const { LegacyColumnFilterUtils } = require("@workspaceui/api-client/src/utils/search-utils");
    (LegacyColumnFilterUtils.createColumnFilterCriteria as jest.Mock).mockImplementation(
      (filters: MRT_ColumnFiltersState) =>
        (filters ?? []).map((f) => ({ fieldName: f.id, operator: "equals", value: f.value }))
    );
    const previousRows = [{ id: "old", name: "Previous parent row" }];
    const nextRows = [{ id: "new", name: "Next parent row" }];

    let resolveFirst: (v: unknown) => void = () => {};
    const firstPromise = new Promise((res) => {
      resolveFirst = res;
    });
    (datasource.get as jest.Mock)
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValue({ ok: true, data: { response: { data: nextRows } } });

    const columns = [{ id: "name", columnName: "name", accessorKey: "name" }] as unknown as Column[];
    const rowsEverRendered: unknown[][] = [];
    const { result, rerender } = renderHook(
      ({ filters }: { filters: MRT_ColumnFiltersState }) => {
        const value = useDatasource({ entity: mockEntity, columns, activeColumnFilters: filters });
        rowsEverRendered.push(value.records);
        return value;
      },
      { initialProps: { filters: [] as MRT_ColumnFiltersState } }
    );
    await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(1));
    rerender({ filters: [{ id: "name", value: "Next" }] });

    await act(async () => {
      resolveFirst({ ok: true, data: { response: { data: previousRows } } });
      await firstPromise;
    });

    await waitFor(() => expect(result.current.records).toEqual(nextRows));
    expect(result.current.loading).toBe(false);
    // The superseded rows were never rendered, not even for a frame
    expect(rowsEverRendered).not.toContainEqual(previousRows);
  });

  describe("directNavigation gating", () => {
    // No "id" entry here on purpose: a tab's `columns` come from its AD_Fields
    // (see parseColumns), and the primary key is virtually never exposed as one.
    // createColumnFilterCriteria's column lookup would never match "id", so these
    // tests must pass without relying on it (regression test for that gap).
    const columns = [{ id: "name", columnName: "name" }] as unknown as Column[];
    const idFilter = [{ id: "id", value: "REC1" }] as MRT_ColumnFiltersState;

    it("sets directNavigation when enabled (form mode)", async () => {
      renderHook(() =>
        useDatasource({ entity: mockEntity, columns, activeColumnFilters: idFilter, enableDirectNavigation: true })
      );
      await waitFor(() => expect(datasource.get).toHaveBeenCalled());
      const params = (datasource.get as jest.Mock).mock.calls[0][1];
      expect(params.directNavigation).toBe(true);
      expect(params.targetRecordId).toBe("REC1");
    });

    it("hard-filters without directNavigation when disabled (grid mode), keeping the id criterion", async () => {
      renderHook(() =>
        useDatasource({ entity: mockEntity, columns, activeColumnFilters: idFilter, enableDirectNavigation: false })
      );
      await waitFor(() => expect(datasource.get).toHaveBeenCalled());
      const params = (datasource.get as jest.Mock).mock.calls[0][1];
      expect(params.directNavigation).toBeUndefined();
      expect(params.targetRecordId).toBeUndefined();
      // The id criterion is still sent, so the grid hard-filters to the single record.
      expect(JSON.stringify(params.criteria)).toContain("REC1");
    });
  });

  describe("id filter with a real matching Column (e.g. generic reference grids)", () => {
    // Some grids (e.g. WindowReferenceGrid's Order/Invoice reference column) have a
    // real Column whose `id` happens to be literally "id" but whose actual queryable
    // field is something else entirely (resolved via filterFieldName). Regression
    // test: this must NOT be hijacked into a raw entity-id equality / directNavigation
    // positioning — that silently drops the real text-search criteria and the grid
    // stops filtering (shows the unfiltered default list instead).
    const columns = [{ id: "id", columnName: "id" }] as unknown as Column[];
    const idFilter = [{ id: "id", value: "I/36" }] as MRT_ColumnFiltersState;

    beforeEach(() => {
      const { LegacyColumnFilterUtils } = require("@workspaceui/api-client/src/utils/search-utils");
      (LegacyColumnFilterUtils.createColumnFilterCriteria as jest.Mock).mockImplementation(() => [
        { fieldName: "reference", operator: "iContains", value: "I/36" },
      ]);
    });

    afterEach(() => {
      const { LegacyColumnFilterUtils } = require("@workspaceui/api-client/src/utils/search-utils");
      (LegacyColumnFilterUtils.createColumnFilterCriteria as jest.Mock).mockImplementation(() => []);
    });

    it("defers to the column-resolved criteria instead of a raw id equality", async () => {
      renderHook(() =>
        useDatasource({ entity: mockEntity, columns, activeColumnFilters: idFilter, enableDirectNavigation: true })
      );
      await waitFor(() => expect(datasource.get).toHaveBeenCalled());
      const params = (datasource.get as jest.Mock).mock.calls[0][1];
      expect(params.directNavigation).toBeUndefined();
      expect(params.targetRecordId).toBeUndefined();
      expect(JSON.stringify(params.criteria)).toContain("reference");
      expect(JSON.stringify(params.criteria)).not.toContain('"fieldName":"id"');
    });
  });

  it("flags a tree answer over TreeDatasourceFetchLimit, with no records", async () => {
    (datasource.get as jest.Mock).mockResolvedValue({
      ok: true,
      data: { response: { status: -1, error: { type: "tooManyNodes" }, data: [] } },
    });
    const { result } = renderHook(() => useDatasource({ entity: mockEntity }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.isTreeLimitExceeded).toBe(true);
    expect(result.current.records).toEqual([]);
    expect(result.current.hasMoreRecords).toBe(false);
  });

  it("does not flag a regular answer", async () => {
    const { result } = renderHook(() => useDatasource({ entity: mockEntity }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.isTreeLimitExceeded).toBe(false);
  });

  it("should handle error during fetch", async () => {
    (datasource.get as jest.Mock).mockRejectedValue(new Error("Fetch failed"));

    const { result } = renderHook(() => useDatasource({ entity: mockEntity }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeDefined();
  });

  describe("failed loads (ETC-98)", () => {
    const FAILURE = new Error("Server error");

    interface FailureProps {
      isImplicitFilterApplied: boolean;
      skip?: boolean;
    }

    const renderWithFilter = (isImplicitFilterApplied: boolean) =>
      renderHook((props: FailureProps) => useDatasource({ entity: mockEntity, ...props }), {
        initialProps: { isImplicitFilterApplied } as FailureProps,
      });

    const lastRequest = () => (datasource.get as jest.Mock).mock.calls.at(-1)?.[1];

    it.each([
      ["with", true],
      ["without", false],
    ])("shows the error %s the implicit filter and keeps the filter on the next refresh", async (_case, isApplied) => {
      (datasource.get as jest.Mock).mockRejectedValueOnce(FAILURE);
      const { result } = renderWithFilter(isApplied);

      await waitFor(() => expect(result.current.error).toBe(FAILURE));
      expect(result.current.loading).toBe(false);
      // The failure is not retried by itself with another filter
      expect(datasource.get).toHaveBeenCalledTimes(1);

      await act(async () => {
        await result.current.refetch();
      });

      expect(datasource.get).toHaveBeenCalledTimes(2);
      expect(lastRequest().isImplicitFilterApplied).toBe(isApplied);
      expect(result.current.error).toBeUndefined();
      expect(result.current.records).toEqual(mockRecords);
    });

    it("shows the error of a background refresh, and the next one clears it", async () => {
      const { result } = renderWithFilter(true);
      await waitFor(() => expect(result.current.records).toEqual(mockRecords));

      (datasource.get as jest.Mock).mockRejectedValueOnce(FAILURE);
      await act(async () => {
        await result.current.refetch({ silent: true });
      });
      expect(result.current.error).toBe(FAILURE);

      await act(async () => {
        await result.current.refetch({ silent: true });
      });
      expect(result.current.error).toBeUndefined();
      expect(lastRequest().isImplicitFilterApplied).toBe(true);
    });

    it("keeps the body the server answered as the error", async () => {
      const body = { response: { status: -1, error: { message: "Wrong query" } } };
      (datasource.get as jest.Mock).mockResolvedValue({ ok: true, data: body });
      const { result } = renderWithFilter(true);

      await waitFor(() => expect(result.current.error).toBe(body));
    });

    it("reports an empty answer as an error", async () => {
      (datasource.get as jest.Mock).mockResolvedValue({ ok: true, data: null });
      const { result } = renderWithFilter(true);

      await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
      expect(result.current.error?.message).toBe("");
    });

    it("forgets the error when the grid has nothing to load", async () => {
      (datasource.get as jest.Mock).mockRejectedValueOnce(FAILURE);
      const { result, rerender } = renderWithFilter(true);
      await waitFor(() => expect(result.current.error).toBe(FAILURE));

      rerender({ isImplicitFilterApplied: true, skip: true });

      expect(result.current.error).toBeUndefined();
    });

    it("does not show the failure of a request that a newer query superseded", async () => {
      let rejectFirst: (reason: Error) => void = () => {};
      const firstRequest = new Promise((_resolve, reject) => {
        rejectFirst = reject;
      });
      (datasource.get as jest.Mock).mockReturnValueOnce(firstRequest);
      const { result, rerender } = renderWithFilter(true);

      rerender({ isImplicitFilterApplied: false });
      await act(async () => rejectFirst(FAILURE));

      await waitFor(() => expect(result.current.records).toEqual(mockRecords));
      expect(result.current.error).toBeUndefined();
    });
  });

  it("should add a record locally", async () => {
    const { result } = renderHook(() => useDatasource({ entity: mockEntity }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.addRecordLocally({ id: "2", name: "New Order" });
    });

    expect(result.current.records).toHaveLength(2);
    expect(result.current.records[0].id).toBe("2");
  });

  it("should remove a record locally", async () => {
    const { result } = renderHook(() => useDatasource({ entity: mockEntity }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.removeRecordLocally("1");
    });

    expect(result.current.records).toHaveLength(0);
  });

  describe("paging (ETP-6303)", () => {
    const PAGE_SIZE = 2;
    const page = (...ids: string[]) => ({ ok: true, data: { response: { data: ids.map((id) => ({ id })) } } });
    const restartedPage = (...ids: string[]) => {
      const response = page(...ids);
      return { ...response, data: { response: { ...response.data.response, startRow: 0 } } };
    };
    const lastRange = () => {
      const params = (datasource.get as jest.Mock).mock.calls.at(-1)[1];
      return { startRow: params.startRow, endRow: params.endRow };
    };
    const renderPaged = async (...pages: unknown[]) => {
      for (const response of pages) {
        (datasource.get as jest.Mock).mockResolvedValueOnce(response);
      }
      const hook = renderHook(() => useDatasource({ entity: mockEntity, params: { pageSize: PAGE_SIZE } }));
      await waitFor(() => expect(hook.result.current.loading).toBe(false));
      return hook;
    };
    const loadNextPage = async (result: { current: ReturnType<typeof useDatasource> }, calls: number) => {
      act(() => result.current.fetchMore());
      await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(calls));
      await waitFor(() => expect(result.current.loading).toBe(false));
    };

    it("starts the next page right after the last loaded row, without repeating it", async () => {
      // Classic answers pageSize + 1 rows: the first page holds rows 0..2
      const { result } = await renderPaged(page("1", "2", "3"), page("4", "5"));
      expect(lastRange()).toEqual({ startRow: 0, endRow: PAGE_SIZE });

      await loadNextPage(result, 2);

      expect(lastRange()).toEqual({ startRow: 3, endRow: 3 + PAGE_SIZE });
      expect(result.current.records.map((r) => r.id)).toEqual(["1", "2", "3", "4", "5"]);
    });

    it("never shows a record twice when two pages overlap", async () => {
      const { result } = await renderPaged(page("1", "2", "3"), page("3", "4"));

      await loadNextPage(result, 2);

      expect(result.current.records.map((r) => r.id)).toEqual(["1", "2", "3", "4"]);
    });

    it("stops paging when Classic answers the first rows again", async () => {
      const { result } = await renderPaged(page("1", "2", "3"), restartedPage("1", "2", "3"));

      await loadNextPage(result, 2);

      expect(result.current.hasMoreRecords).toBe(false);
      expect(result.current.records.map((r) => r.id)).toEqual(["1", "2", "3"]);
    });

    it("moves the next page back one row after a loaded record is removed", async () => {
      const { result } = await renderPaged(page("1", "2", "3"), page("4", "5"));

      act(() => result.current.removeRecordLocally("2"));
      await loadNextPage(result, 2);

      expect(lastRange().startRow).toBe(2);
    });

    it("keeps the next page when the removed record was not loaded from the server", async () => {
      const { result } = await renderPaged(page("1", "2", "3"), page("4", "5"));

      act(() => result.current.removeRecordLocally("missing"));
      await loadNextPage(result, 2);

      expect(lastRange().startRow).toBe(3);
    });

    it("asks for the first rows again on a refetch", async () => {
      const { result } = await renderPaged(page("1", "2", "3"), page("4", "5"), page("1", "2", "3"));
      await loadNextPage(result, 2);

      await act(async () => {
        await result.current.refetch();
      });

      expect(lastRange().startRow).toBe(0);
      expect(result.current.records.map((r) => r.id)).toEqual(["1", "2", "3"]);
    });
  });

  describe("hasFirstFetchCompleted", () => {
    // Distinguishes "a real datasource fetch has delivered a result" from the
    // pre-fetch placeholder (initial state or the `skip` phase). Consumers gate
    // load-time lifecycle hooks on it so an empty result set is fired only once
    // a genuine fetch completed — not on the empty placeholder.

    it("is false before the first fetch resolves and true once it completes", async () => {
      const { result } = renderHook(() => useDatasource({ entity: mockEntity }));

      expect(result.current.hasFirstFetchCompleted).toBe(false);

      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(result.current.hasFirstFetchCompleted).toBe(true);
    });

    it("stays false while `skip` is active even though `loaded` flips true", async () => {
      const { result } = renderHook(() => useDatasource({ entity: mockEntity, skip: true }));

      // `loaded` is flipped true during skip so consumers hide the spinner, but
      // no real fetch ran, so `hasFirstFetchCompleted` must remain false.
      await waitFor(() => expect(result.current.loaded).toBe(true));

      expect(result.current.hasFirstFetchCompleted).toBe(false);
      expect(datasource.get).not.toHaveBeenCalled();
    });

    it("becomes true even when the fetch returns zero rows", async () => {
      (datasource.get as jest.Mock).mockResolvedValue({ ok: true, data: { response: { data: [] } } });

      const { result } = renderHook(() => useDatasource({ entity: mockEntity }));
      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(result.current.records).toEqual([]);
      expect(result.current.hasFirstFetchCompleted).toBe(true);
    });
  });

  describe("locally-added rows survive refetches", () => {
    // Reproduces the Add Payment / GL Items bug: the user creates a row, the
    // PayScript fires and changes form values, those values feed into
    // datasourceOptions, the hook refetches with new params, and (before the fix)
    // the locally-added row was wiped because page-1 replaced records entirely.

    it("preserves `_locallyAdded` rows when a refetch returns no matching id", async () => {
      const { result, rerender } = renderHook(
        ({ params }: { params: Record<string, unknown> }) => useDatasource({ entity: mockEntity, params }),
        { initialProps: { params: { tabId: "T1" } } }
      );
      await waitFor(() => expect(result.current.loading).toBe(false));

      act(() => {
        result.current.addRecordLocally({ id: "local-1", name: "GL Item draft", _locallyAdded: true });
      });
      expect(result.current.records.some((r) => r.id === "local-1")).toBe(true);

      // PayScript-style refetch trigger: a new params reference reusing the
      // page-1 replace path. Server still returns the original record set.
      rerender({ params: { tabId: "T1", amount_gl_items: "-50.00" } });
      await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(2));

      expect(result.current.records.some((r) => r.id === "local-1")).toBe(true);
      expect(result.current.records.some((r) => r.id === "1")).toBe(true);
    });

    it("drops `_locallyAdded` row if the same id arrives from the server (avoids duplicates)", async () => {
      (datasource.get as jest.Mock)
        .mockResolvedValueOnce({ ok: true, data: { response: { data: [] } } })
        .mockResolvedValueOnce({
          ok: true,
          data: { response: { data: [{ id: "local-1", name: "Now on server" }] } },
        });

      const { result, rerender } = renderHook(
        ({ params }: { params: Record<string, unknown> }) => useDatasource({ entity: mockEntity, params }),
        { initialProps: { params: { tabId: "T1" } } }
      );
      await waitFor(() => expect(result.current.loading).toBe(false));

      act(() => {
        result.current.addRecordLocally({ id: "local-1", name: "Draft", _locallyAdded: true });
      });

      rerender({ params: { tabId: "T1", x: 1 } });
      await waitFor(() => {
        const rows = result.current.records.filter((r) => r.id === "local-1");
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe("Now on server");
      });
    });

    it("does not preserve non-`_locallyAdded` rows on refetch (no behaviour change for server-driven rows)", async () => {
      (datasource.get as jest.Mock)
        .mockResolvedValueOnce({ ok: true, data: { response: { data: mockRecords } } })
        .mockResolvedValueOnce({ ok: true, data: { response: { data: [{ id: "99", name: "Refreshed" }] } } });

      const { result, rerender } = renderHook(
        ({ params }: { params: Record<string, unknown> }) => useDatasource({ entity: mockEntity, params }),
        { initialProps: { params: { tabId: "T1" } } }
      );
      await waitFor(() => expect(result.current.loading).toBe(false));

      // No `_locallyAdded` flag → record should be replaced like before.
      act(() => {
        result.current.addRecordLocally({ id: "transient", name: "Just appended" });
      });

      rerender({ params: { tabId: "T1", x: 1 } });
      await waitFor(() => {
        expect(result.current.records.some((r) => r.id === "99")).toBe(true);
        expect(result.current.records.some((r) => r.id === "transient")).toBe(false);
      });
    });
  });

  it("does not repeat a first load still on its way when it is asked again for the same query", async () => {
    let resolveFirst: (v: unknown) => void = () => {};
    const firstPromise = new Promise((res) => {
      resolveFirst = res;
    });
    (datasource.get as jest.Mock).mockReturnValueOnce(firstPromise);
    const columnsOf = () => [{ id: "name", columnName: "name", accessorKey: "name" }] as unknown as Column[];
    const { rerender } = renderHook(
      ({ columns }: { columns: Column[] }) => useDatasource({ entity: mockEntity, columns }),
      {
        initialProps: { columns: columnsOf() },
      }
    );
    await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(1));

    // Same columns, rebuilt: the query is recomputed with the same content while the first load is in flight
    rerender({ columns: columnsOf() });
    await act(async () => {
      resolveFirst({ ok: true, data: { response: { data: mockRecords } } });
      await firstPromise;
    });

    expect(datasource.get).toHaveBeenCalledTimes(1);
  });

  describe("withRequestContext", () => {
    const CONTEXT_KEY = "@Order.id@";
    type Props = { selected: string };
    /** The record selected in the grid's own tab, added when each request is sent. */
    const renderWithContext = (initialProps: Props) =>
      renderHook(
        ({ selected }: Props) =>
          useDatasource({
            entity: mockEntity,
            withRequestContext: (params) => ({ ...params, [CONTEXT_KEY]: selected }),
          }),
        { initialProps }
      );
    const lastSent = () => (datasource.get as jest.Mock).mock.calls.at(-1)?.[1];

    it("adds the context to the request and to the params other requests reuse", async () => {
      const { result } = renderWithContext({ selected: "r1" });
      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(lastSent()[CONTEXT_KEY]).toBe("r1");
      expect(result.current.getRequestParams()[CONTEXT_KEY]).toBe("r1");
    });

    it("does not fetch again when only the context changes, and sends the new one with the next request", async () => {
      const { result, rerender } = renderWithContext({ selected: "r1" });
      await waitFor(() => expect(result.current.loading).toBe(false));
      const callsAfterFirstFetch = (datasource.get as jest.Mock).mock.calls.length;

      rerender({ selected: "r2" });
      expect(datasource.get).toHaveBeenCalledTimes(callsAfterFirstFetch);

      await act(async () => {
        await result.current.refetch();
      });
      expect(lastSent()[CONTEXT_KEY]).toBe("r2");
    });

    it("sends the params as they are without it", async () => {
      const { result } = renderHook(() => useDatasource({ entity: mockEntity }));
      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(lastSent()).not.toHaveProperty(CONTEXT_KEY);
    });
  });

  describe("refetchKey", () => {
    type Props = { trxType: string; refetchKey: string };
    const renderWithKey = (initialProps: Props) =>
      renderHook(
        ({ trxType, refetchKey }: Props) =>
          useDatasource({ entity: mockEntity, params: { transaction_type: trxType } as never, refetchKey }),
        { initialProps }
      );
    const lastSentTrxType = () => {
      const calls = (datasource.get as jest.Mock).mock.calls;
      return calls[calls.length - 1][1].transaction_type;
    };

    it("does not refetch when only params change after the first fetch", async () => {
      const { result, rerender } = renderWithKey({ trxType: "I", refetchKey: "k1" });
      await waitFor(() => expect(result.current.hasFirstFetchCompleted).toBe(true));
      const callsAfterFirstFetch = (datasource.get as jest.Mock).mock.calls.length;

      rerender({ trxType: "O", refetchKey: "k1" });

      expect(datasource.get).toHaveBeenCalledTimes(callsAfterFirstFetch);
    });

    it("an explicit refetch sends the latest params, not the ones of the first fetch", async () => {
      const { result, rerender } = renderWithKey({ trxType: "I", refetchKey: "k1" });
      await waitFor(() => expect(result.current.hasFirstFetchCompleted).toBe(true));
      expect(lastSentTrxType()).toBe("I");

      rerender({ trxType: "O", refetchKey: "k1" });
      await act(async () => {
        await result.current.refetch();
      });

      expect(lastSentTrxType()).toBe("O");
    });

    it("a refetchKey change refetches with the latest params", async () => {
      const { result, rerender } = renderWithKey({ trxType: "I", refetchKey: "k1" });
      await waitFor(() => expect(result.current.hasFirstFetchCompleted).toBe(true));
      const callsAfterFirstFetch = (datasource.get as jest.Mock).mock.calls.length;

      rerender({ trxType: "B", refetchKey: "k2" });

      await waitFor(() => expect(datasource.get).toHaveBeenCalledTimes(callsAfterFirstFetch + 1));
      expect(lastSentTrxType()).toBe("B");
    });
  });
});
