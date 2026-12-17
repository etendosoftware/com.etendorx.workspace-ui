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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { act, renderHook } from "@testing-library/react";
import { FieldType } from "@workspaceui/api-client/src/api/types";
import { useTableData } from "../useTableData";

const PRODUCT_FIELD = "product";
const PARENT = { fieldName: "salesOrder", operator: "equals", value: "order-1" };
const OWN_FILTER = { fieldName: "product$_identifier", operator: "iEquals", value: "Final good A" };
const OTHER_FILTER = { fieldName: "uOM$_identifier", operator: "iEquals", value: "Unit" };
const GRID_CONTEXT = { "@Order.id@": "order-1" };

const mockFetchFilterOptions = jest.fn();
const mockTableColumnFilters = [{ id: PRODUCT_FIELD, value: [{ id: "p1", label: "A", value: "Final good A" }] }];
const mockColumn = {
  id: PRODUCT_FIELD,
  name: PRODUCT_FIELD,
  columnName: PRODUCT_FIELD,
  type: FieldType.TABLEDIR,
  referencedEntity: "Product",
};
const mockTab = { id: "187", window: "143", entityName: "OrderLine", tabLevel: 0, parentColumns: [], fields: {} };
const mockToolbar = { setIsImplicitFilterApplied: jest.fn() };
const mockSelected = { graph: { getSelected: () => null, getParent: () => null } };
const mockColumns: unknown[] = [];
const mockPersistence = {
  tableColumnFilters: mockTableColumnFilters,
  tableColumnVisibility: { [PRODUCT_FIELD]: true },
  tableColumnSorting: [],
  tableColumnGrouping: [],
  isImplicitFilterApplied: true,
  setTableColumnFilters: jest.fn(),
  setTableColumnVisibility: jest.fn(),
  setTableColumnSorting: jest.fn(),
  setTableColumnOrder: jest.fn(),
  setIsImplicitFilterApplied: jest.fn(),
};
const mockColumnFilters = {
  columnFilters: [{ id: PRODUCT_FIELD, currentPage: 1, selectedOptions: [] }],
  setColumnFilter: jest.fn(),
  setColumnFilters: jest.fn(),
  setFilterOptions: jest.fn(),
  loadFilterOptions: jest.fn(),
  loadMoreFilterOptions: jest.fn(),
};
const mockDatasourceResult = {
  records: [],
  isTreeLimitExceeded: false,
  loading: false,
  error: null,
  hasMoreRecords: false,
  fetchMore: jest.fn(),
  getRequestParams: () => ({ ...GRID_CONTEXT, pageSize: 100, criteria: [PARENT, OWN_FILTER, OTHER_FILTER] }),
};

jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/utils/tableColumns", () => ({ parseColumns: () => [mockColumn] }));
jest.mock("@/hooks/table/useInitialViewPending", () => ({ useInitialViewPending: () => false }));
jest.mock("@/hooks/table/useParentRecordPending", () => ({ useParentRecordPending: () => false }));
jest.mock("../../../contexts/searchContext", () => ({ useSearch: () => ({ searchQuery: "" }) }));
jest.mock("../../../contexts/language", () => ({
  useLanguage: () => ({ language: "en_US", getLabel: (code: string) => code }),
}));
jest.mock("../../../contexts/tab", () => ({
  useTabContext: () => ({ tab: mockTab, parentTab: null, parentRecord: null, parentRecords: [] }),
}));
jest.mock("../../../contexts/CurrentWindowContext", () => ({ useCurrentWindowIdentifier: () => "143_1" }));
jest.mock("../../../contexts/ToolbarContext", () => ({ useToolbarCommands: () => mockToolbar }));
jest.mock("../../useSelected", () => ({ useSelected: () => mockSelected }));
jest.mock("../../useTreeModeMetadata", () => ({
  useTreeModeMetadata: () => ({ treeMetadata: { supportsTreeMode: false }, loading: false }),
}));
jest.mock("../../useTableStatePersistenceTab", () => ({ useTableStatePersistenceTab: () => mockPersistence }));
jest.mock("../../useDatasource", () => ({ useDatasource: () => mockDatasourceResult }));
jest.mock("../useColumns", () => ({ useColumns: () => mockColumns }));
jest.mock("@workspaceui/api-client/src/hooks/useColumnFilters", () => ({ useColumnFilters: () => mockColumnFilters }));
jest.mock("@workspaceui/api-client/src/hooks/useColumnFilterData", () => ({
  useColumnFilterData: () => ({ fetchFilterOptions: mockFetchFilterOptions }),
}));

describe("useTableData column filter options", () => {
  beforeEach(() => mockFetchFilterOptions.mockReset().mockResolvedValue([]));

  it.each(["handleLoadFilterOptions", "handleLoadMoreFilterOptions"] as const)(
    "%s asks for the values of the records the grid can show, without the filter of the column",
    async (handler) => {
      const { result } = renderHook(() => useTableData({ isTreeMode: false }));

      await act(async () => {
        await result.current[handler](PRODUCT_FIELD, "final");
      });

      expect(mockFetchFilterOptions).toHaveBeenCalledWith(
        expect.objectContaining({
          distinctField: PRODUCT_FIELD,
          searchQuery: "final",
          extraParams: { ...GRID_CONTEXT, criteria: [PARENT, OTHER_FILTER] },
        })
      );
    }
  );
});
