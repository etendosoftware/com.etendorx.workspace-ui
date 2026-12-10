// Mock Next.js server dependencies
jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
  revalidateTag: jest.fn(),
}));

jest.mock("@/app/actions/revalidate", () => ({
  revalidateDopoProcess: jest.fn(),
}));

import { render, screen, fireEvent } from "@testing-library/react";
import type { Column, EntityData, Field } from "@workspaceui/api-client/src/api/types";
import {
  getBooleanEditProps,
  GridTopToolbar,
  extractActualValue,
  mergeDefaultsIntoParams,
  mergeCurrentValuesIntoParams,
  resolveParentContextId,
  updateLocalRecordFromSelection,
  resolveSelectionUpdate,
  selectContextRecord,
  applyDynamicKeys,
  buildValidColumnNames,
  applyRecordValues,
  evaluateFieldReadOnlyLogic,
  buildGridCriteria,
  applyPickGridOrder,
  applyTabExtraProperties,
  EXTRA_PROPERTIES_PARAM,
  fireSelectionToggle,
  SQL_ORDER_BY_PARAM,
  buildDeselectedRecord,
  buildDiscardedEdits,
  rememberDeliveredRows,
  applyEditToRows,
  applyEditToReadStore,
  buildValidatorCandidate,
  shouldRunColumnValidators,
  identifyGrid,
  runColumnValidator,
  selectionSubscriber,
  addSubscriber,
  normalizeScriptCriteria,
  columnOnChangeTargets,
  withoutRecordIdentity,
  applyRowsTransform,
  columnFiltersToValues,
  valuesToColumnFilters,
  countSelectionChanges,
  hasSelectedValidatorErrors,
  isValidatorError,
  updateValidatorErrors,
  updateAllValidatorErrors,
  mergeLocalRowsEcho,
  revalidatesAllRows,
  withoutRowErrors,
  gridWrapperStateClass,
  applyButtonOwnerViewTabId,
  decideDatasourceSync,
  classicColumnName,
  withDbColumnKeys,
  withSummaryFooters,
  withFieldDbColumn,
  seedDeliveredSelection,
  rowIndexOf,
  publishDeliveredRows,
  syncGridSelectionToLocalRecords,
  syncPersistentSelection,
  findMatchingRecord,
  isFieldVisibleForContext,
} from "../WindowReferenceGrid";
import "@testing-library/jest-dom";

// Mock MRT components to avoid context errors
jest.mock("material-react-table", () => ({
  ...jest.requireActual("material-react-table"),
  MRT_ToggleFiltersButton: ({ onClick }: any) => (
    <button data-testid="MRT_ToggleFiltersButton__ce8544" onClick={onClick}>
      Filters
    </button>
  ),
  MRT_ShowHideColumnsButton: () => <button data-testid="MRT_ShowHideColumnsButton__ce8544">Columns</button>,
  MRT_ToggleDensePaddingButton: () => <button data-testid="MRT_ToggleDensePaddingButton__ce8544">Padding</button>,
  MRT_ToggleFullScreenButton: () => <button data-testid="MRT_ToggleFullScreenButton__ce8544">Full Screen</button>,
}));

describe("WindowReferenceGrid Coverage Tests", () => {
  describe("getBooleanEditProps", () => {
    it("should return the correct configuration for boolean fields", () => {
      const mockCell = { getValue: () => "Y" };
      const props = getBooleanEditProps(mockCell);

      expect(props.select).toBe(true);
      expect(props.children).toHaveLength(2);
      expect(props.SelectProps.native).toBe(true);
    });
  });

  describe("Utility Functions", () => {
    it("extractActualValue should extract value from object", () => {
      expect(extractActualValue({ value: "test" })).toBe("test");
      expect(extractActualValue("direct")).toBe("direct");
    });

    it("mergeDefaultsIntoParams should merge values", () => {
      const defaults = { a: "1", b: { value: "2" } };
      const merged: any = {};
      mergeDefaultsIntoParams(defaults, merged);
      expect(merged).toEqual({ a: "1", b: "2" });
    });

    it("mergeCurrentValuesIntoParams should merge and override", () => {
      const currents = { a: "3", c: "4" };
      const merged: any = { a: "1" };
      mergeCurrentValuesIntoParams(currents, merged);
      expect(merged).toEqual({ a: "3", c: "4" });
    });

    it("resolveParentContextId should resolve ID from various keys", () => {
      const recordValues = { inpkey: "12345678901234567890123456789012" };
      const { parentContextId } = resolveParentContextId("KEY", recordValues, {});
      expect(parentContextId).toBe("12345678901234567890123456789012");
    });

    it("updateLocalRecordFromSelection should update amounts", () => {
      const record = { id: "1", amount: 10 };
      const selection = { amount: 20 };
      const updated = updateLocalRecordFromSelection(record as any, selection);
      expect(updated?.amount).toBe(20);
    });

    it("updateLocalRecordFromSelection does NOT overwrite when the selection amount matches the record", () => {
      // Regression guard for the Add Payment Order/Invoice "amount -> 0" clobber:
      // once the selection snapshot carries the freshly distributed value (the
      // handleRowSelection read-store fix), the selection-sync becomes idempotent
      // and must NOT push the (now-equal) amount back over the grid's value.
      const record = { id: "1", amount: 2.07 };
      const selection = { id: "1", amount: 2.07 };
      expect(updateLocalRecordFromSelection(record as any, selection)).toBeNull();
    });

    it("resolveSelectionUpdate keeps every toggle a script makes in one run", () => {
      // Add Payment distributes 300 over three invoices: it keeps the first, selects the second and deselects the
      // third without a render in between. Each toggle starts from the selection the previous one applied.
      const rendered = { inv1: true };
      let applied = rendered;
      applied = resolveSelectionUpdate((prev) => ({ ...prev, inv2: true }), applied);
      applied = resolveSelectionUpdate((prev) => ({ ...prev, inv3: false }), applied);
      expect(applied).toEqual({ inv1: true, inv2: true, inv3: false });
      // Starting from the rendered selection, as before, loses the second invoice.
      expect(resolveSelectionUpdate((prev) => ({ ...prev, inv3: false }), rendered)).toEqual({
        inv1: true,
        inv3: false,
      });
    });

    it("resolveSelectionUpdate takes a plain selection as it is", () => {
      expect(resolveSelectionUpdate({ inv9: true }, { inv1: true })).toEqual({ inv9: true });
    });

    it("selectContextRecord puts the record of the context where getSelectedRecords reads it", () => {
      const cache = new Map<string, any>();
      const invoice = { id: "INV1", outstandingAmount: 24.64 };
      const rows = [invoice, { id: "INV2" }];
      const update = selectContextRecord(cache, invoice as any, rows as any, "order_invoice");
      expect(Array.from(cache.values())).toEqual([invoice]);
      expect(update({ credit_to_use: { _selection: [], _allRows: [] } } as any)).toEqual({
        credit_to_use: { _selection: [], _allRows: [] },
        order_invoice: { _selection: [invoice], _allRows: rows },
      });
    });

    it("applyDynamicKeys should apply org and client keys", () => {
      const recordValues = { inpadOrgId: "ORG1", inpadClientId: "CLIENT1" };
      const options: any = {};
      applyDynamicKeys(recordValues, undefined, options);
      expect(options.ad_org_id).toBe("ORG1");
      expect(options.ad_client_id).toBe("CLIENT1");
    });

    it("buildValidColumnNames should build a set of valid column names", () => {
      const tabFields = { f1: { columnName: "COL1" } };
      const propFields = [{ name: "PROP1" }];
      const result = buildValidColumnNames(tabFields, propFields);
      expect(result.has("col1")).toBe(true);
      expect(result.has("prop1")).toBe(true);
      expect(result.has("ad_org_id")).toBe(true);
    });

    it("applyRecordValues should apply record values to options", () => {
      const parameters = { p1: { name: "param1", dBColumnName: "COL1" } };
      const recordValues = { param1: "VAL1" };
      const validColumnNames = new Set(["col1"]);
      const options: any = {};
      applyRecordValues(parameters, recordValues, validColumnNames, options);
      expect(options.COL1).toBe("VAL1");
    });

    it("evaluateFieldReadOnlyLogic should return true for static read-only flags", () => {
      expect(evaluateFieldReadOnlyLogic({ readOnly: true }, {})).toBe(true);
      expect(evaluateFieldReadOnlyLogic({ isReadOnly: true }, {})).toBe(true);
    });

    it("buildGridCriteria should build criteria from filter expressions map", () => {
      const filterExpressions = {
        grid1: { field1: "val1" },
      };
      const result = buildGridCriteria(filterExpressions, "grid1");
      expect(result).toHaveLength(1);
      expect(result[0].fieldName).toBe("field1");
    });
  });

  describe("applyPickGridOrder", () => {
    const rawColumns = [{ id: "col1", columnName: "col1", header: "Col 1" }] as Column[];
    const ORDER_CLAUSE = "obSelected desc, lineNo";
    const SQL_ORDER_CLAUSE = "2, 3";

    const order = (sorting: { id: string; desc: boolean }[], tab?: Record<string, string | null>) => {
      const options: Record<string, unknown> = {};
      applyPickGridOrder(options, sorting, rawColumns, tab);
      return options;
    };

    it("sends the tab clauses as _orderBy and _sqlOrderBy and no default _sortBy", () => {
      expect(order([], { hqlorderbyclause: ORDER_CLAUSE, sQLOrderByClause: SQL_ORDER_CLAUSE })).toEqual({
        _orderBy: ORDER_CLAUSE,
        [SQL_ORDER_BY_PARAM]: SQL_ORDER_CLAUSE,
      });
    });

    it("sends nothing without clauses nor a user sort", () => {
      expect(order([], { hqlorderbyclause: null, sQLOrderByClause: "" })).toEqual({});
      expect(order([])).toEqual({});
    });

    it("adds the user sort as _sortBy next to the tab clause", () => {
      expect(order([{ id: "col1", desc: true }], { hqlorderbyclause: ORDER_CLAUSE })).toEqual({
        _orderBy: ORDER_CLAUSE,
        sortBy: "-col1",
        isSorting: true,
      });
    });
  });

  describe("applyTabExtraProperties", () => {
    it("asks for the property fields of the grid tab, as the window grids do", () => {
      const options: Record<string, unknown> = {};
      const fields = {
        precision: { name: "Standard Precision", column: { propertyPath: "currency.standardPrecision" } },
        amount: { name: "Amount", column: { propertyPath: "amount" } },
      } as unknown as Record<string, Field>;

      applyTabExtraProperties(options, fields);

      expect(options).toEqual({ [EXTRA_PROPERTIES_PARAM]: "currency.standardPrecision" });
    });

    it("adds nothing when the tab has no property fields", () => {
      const options: Record<string, unknown> = {};

      applyTabExtraProperties(options);

      expect(options).toEqual({});
    });
  });

  describe("Classic filter editor values", () => {
    const COLUMNS = [
      { id: "Payment Method", header: "Payment Method", hqlName: "paymentMethodName", columnName: "paymentMethodName" },
    ] as never[];

    it("reads the column filters by field name", () => {
      expect(columnFiltersToValues([{ id: "Payment Method", value: "Transfer" }], COLUMNS)).toEqual({
        paymentMethodName: "Transfer",
      });
    });

    it("turns filter editor values into column filters, leaving out empty values and unknown fields", () => {
      expect(valuesToColumnFilters({ paymentMethodName: "Transfer", documentNo: "1000", other: "" }, COLUMNS)).toEqual([
        { id: "Payment Method", value: "Transfer" },
      ]);
    });
  });

  describe("applyRowsTransform (Classic transformData)", () => {
    const ROWS = [{ id: "B,A" }] as EntityData[];

    it("passes copies of the delivered rows through the script's transform", () => {
      const transformed = applyRowsTransform((rows) => {
        rows[0].id = "A,B";
        return rows;
      }, ROWS);
      expect(transformed).toEqual([{ id: "A,B" }]);
      expect(ROWS[0].id).toBe("B,A");
    });

    it("keeps the rows when there is no transform, it fails or it returns no list", () => {
      expect(applyRowsTransform(undefined, ROWS)).toBe(ROWS);
      expect(
        applyRowsTransform(() => {
          throw new Error("boom");
        }, ROWS)
      ).toBe(ROWS);
      expect(applyRowsTransform(() => undefined as never, ROWS)).toBe(ROWS);
    });
  });

  describe("withoutRecordIdentity (Classic newFn values)", () => {
    it("drops the identity of a copied row, so the grid takes it as new", () => {
      expect(withoutRecordIdentity({ id: "R-1", _identifier: "Row", glitem: "G", paidOut: 0 })).toEqual({
        glitem: "G",
        paidOut: 0,
      });
    });

    it("gives no values for anything but an object", () => {
      expect(withoutRecordIdentity(undefined)).toBeUndefined();
      expect(withoutRecordIdentity("x")).toBeUndefined();
    });
  });

  describe("countSelectionChanges", () => {
    it("counts the rows added and removed", () => {
      expect(countSelectionChanges(new Set(["1", "2"]), new Set(["2", "3", "4"]))).toBe(3);
      expect(countSelectionChanges(new Set(["1"]), new Set(["1"]))).toBe(0);
    });
  });

  describe("fireSelectionToggle", () => {
    it("tells the subscribers whether the toggle is part of a change of several rows", () => {
      const subscriber = jest.fn();
      const record = { id: "1" } as EntityData;

      fireSelectionToggle([subscriber], record, true, jest.fn(), { bulk: true });
      fireSelectionToggle([subscriber], record, false, jest.fn());

      expect(subscriber.mock.calls).toEqual([
        [record, true, { bulk: true }],
        [record, false, { bulk: false }],
      ]);
    });

    it("commits the values a subscriber wrote on the row, as a Classic selection function", () => {
      const record = { id: "1", pending: 2, receiving: null } as unknown as EntityData;
      const commit = jest.fn();

      fireSelectionToggle(
        [
          (row) => {
            (row as Record<string, unknown>).receiving = 2;
          },
        ],
        record,
        true,
        commit
      );

      expect(commit).toHaveBeenCalledWith(record, { receiving: 2 });
    });

    it("commits nothing when the subscribers wrote nothing, and keeps going after one fails", () => {
      const record = { id: "1" } as EntityData;
      const commit = jest.fn();
      const second = jest.fn();

      fireSelectionToggle(
        [
          () => {
            throw new Error("boom");
          },
          second,
        ],
        record,
        false,
        commit
      );

      expect(second).toHaveBeenCalledWith(record, false, { bulk: false });
      expect(commit).not.toHaveBeenCalled();
    });
  });

  describe("buildDeselectedRecord", () => {
    it("clears obSelected when true", () => {
      const record = { id: "1", obSelected: true } as EntityData;
      const { updated, changed } = buildDeselectedRecord(record);
      expect(updated.obSelected).toBe(false);
      expect(changed).toBe(true);
    });

    it("resets payment to 0 when non-zero", () => {
      const record = { id: "1", payment: 100 } as EntityData;
      const { updated, changed } = buildDeselectedRecord(record);
      expect(updated.payment).toBe(0);
      expect(changed).toBe(true);
    });

    it("keeps amount and paymentAmount: they go back to the delivered values, as Classic discardEdits", () => {
      const record = { id: "1", amount: 50, paymentAmount: 75 } as EntityData;
      const { updated, changed } = buildDeselectedRecord(record);
      expect(changed).toBe(false);
      expect(updated.amount).toBe(50);
      expect(updated.paymentAmount).toBe(75);
    });

    it("does not mutate record when all fields are already reset", () => {
      const record = { id: "1", obSelected: false, payment: 0, amount: 0, paymentAmount: 0 } as EntityData;
      const { updated, changed } = buildDeselectedRecord(record);
      expect(changed).toBe(false);
      expect(updated).toEqual(record);
    });

    it("resets the selection fields at once and leaves the amounts", () => {
      const record = { id: "1", obSelected: true, payment: 10, amount: 20, paymentAmount: 30 } as EntityData;
      const { updated, changed } = buildDeselectedRecord(record);
      expect(changed).toBe(true);
      expect(updated.obSelected).toBe(false);
      expect(updated.payment).toBe(0);
      expect(updated.amount).toBe(20);
      expect(updated.paymentAmount).toBe(30);
    });
  });

  describe("GridTopToolbar", () => {
    const mockTable = {
      getSelectedRowModel: () => ({ rows: { length: 2 } }),
      getState: () => ({ columnFilters: [] }),
      setColumnFilters: jest.fn(),
    };

    const mockProps = {
      table: mockTable,
      parameterName: "Test Parameter",
      showTitle: true,
      t: (key: string) => key,
      handleClearSelections: jest.fn(),
      isImplicitFilterApplied: true,
      initialIsFilterApplied: false,
      handleMRTColumnFiltersChange: jest.fn(),
      setIsImplicitFilterApplied: jest.fn(),
    };

    it("should render the parameter name and results count", () => {
      render(<GridTopToolbar {...mockProps} />);

      expect(screen.getByText("Test Parameter")).toBeInTheDocument();
      expect(screen.getByText("2 table.selection.multiple")).toBeInTheDocument();
    });

    it("should handle implicit filter button click to remove implicit filter", () => {
      const propsWithImplicitFilter = {
        ...mockProps,
        initialIsFilterApplied: true,
        isImplicitFilterApplied: true,
      };

      render(<GridTopToolbar {...propsWithImplicitFilter} />);

      const filterButton = screen.getByTestId("implicit-filter-button");
      fireEvent.click(filterButton);

      expect(mockProps.setIsImplicitFilterApplied).toHaveBeenCalledWith(false);
    });

    it("should disable the implicit filter button when implicit filter is not applied", () => {
      const propsWithoutImplicitFilter = {
        ...mockProps,
        initialIsFilterApplied: true,
        isImplicitFilterApplied: false,
      };

      render(<GridTopToolbar {...propsWithoutImplicitFilter} />);

      const filterButton = screen.getByTestId("implicit-filter-button");
      expect(filterButton).toBeDisabled();
    });

    it("should call handleClearSelections when clear button is clicked", () => {
      render(<GridTopToolbar {...mockProps} />);

      const clearButton = screen.getByText("common.clear");
      fireEvent.click(clearButton);

      expect(mockProps.handleClearSelections).toHaveBeenCalled();
    });
  });
});

describe("syncGridSelectionToLocalRecords", () => {
  const makeRecord = (overrides?: Partial<EntityData>): EntityData =>
    ({ id: "1", amount: 0, paymentAmount: 0, obSelected: false, ...overrides }) as EntityData;

  it("calls setLocalRecords when a matching selection updates a record", () => {
    const setLocalRecords = jest.fn();
    const localRecords = [makeRecord({ id: "1", amount: 0 })];
    const externalSelection = [{ id: "1", amount: 50 }];
    syncGridSelectionToLocalRecords(externalSelection, localRecords, setLocalRecords);
    expect(setLocalRecords).toHaveBeenCalledTimes(1);
    const updated = setLocalRecords.mock.calls[0][0] as EntityData[];
    expect(updated[0].amount).toBe(50);
  });

  it("keeps the amounts of records not present in externalSelection, as Classic", () => {
    const setLocalRecords = jest.fn();
    const localRecords = [makeRecord({ id: "2", amount: 100, paymentAmount: 20 })];
    syncGridSelectionToLocalRecords([], localRecords, setLocalRecords);
    expect(setLocalRecords).not.toHaveBeenCalled();
  });

  it("does not call setLocalRecords when nothing changed", () => {
    const setLocalRecords = jest.fn();
    const localRecords = [makeRecord({ id: "1", amount: 0, paymentAmount: 0, obSelected: false })];
    syncGridSelectionToLocalRecords([], localRecords, setLocalRecords);
    expect(setLocalRecords).not.toHaveBeenCalled();
  });

  it("handles empty localRecords without calling setLocalRecords", () => {
    const setLocalRecords = jest.fn();
    syncGridSelectionToLocalRecords([{ id: "1", amount: 10 }], [], setLocalRecords);
    expect(setLocalRecords).not.toHaveBeenCalled();
  });

  it("updates only the matching record and leaves others unchanged", () => {
    const setLocalRecords = jest.fn();
    const localRecords = [
      makeRecord({ id: "1", amount: 0 }),
      makeRecord({ id: "2", amount: 99, paymentAmount: 5, obSelected: true }),
    ];
    const externalSelection = [{ id: "1", amount: 30 }];
    syncGridSelectionToLocalRecords(externalSelection, localRecords, setLocalRecords);
    expect(setLocalRecords).toHaveBeenCalledTimes(1);
    const updated = setLocalRecords.mock.calls[0][0] as EntityData[];
    expect(updated[0].amount).toBe(30);
    // record id=2 not in selection keeps its values
    expect(updated[1].amount).toBe(99);
    expect(updated[1].paymentAmount).toBe(5);
  });
});

describe("syncPersistentSelection", () => {
  const makeRecord = (overrides?: Partial<EntityData>): EntityData => ({ id: "1", ...overrides }) as EntityData;

  it("sets selected rows and ignores unselected ones", () => {
    const cache = new Map<string, EntityData>();
    const r1 = makeRecord({ id: "1" });
    const r2 = makeRecord({ id: "2" });
    syncPersistentSelection(cache, [r1, r2], { "1": true });
    expect(Array.from(cache.keys())).toEqual(["1"]);
    expect(cache.get("1")).toBe(r1);
    expect(cache.has("2")).toBe(false);
  });

  it("deletes a previously cached row when it is re-synced as unselected", () => {
    const cache = new Map<string, EntityData>();
    const r1 = makeRecord({ id: "1" });
    const r2 = makeRecord({ id: "2" });
    syncPersistentSelection(cache, [r1, r2], { "1": true });
    syncPersistentSelection(cache, [r1, r2], { "2": true });
    expect(cache.has("1")).toBe(false);
    expect(cache.get("2")).toBe(r2);
  });

  it("empties the cache when nothing is selected", () => {
    const cache = new Map<string, EntityData>();
    const r1 = makeRecord({ id: "1" });
    syncPersistentSelection(cache, [r1], { "1": true });
    syncPersistentSelection(cache, [r1], {});
    expect(cache.size).toBe(0);
  });

  it("keys the cache by String(record.id) for non-string ids", () => {
    const cache = new Map<string, EntityData>();
    const record = makeRecord({ id: 7 as unknown as string });
    syncPersistentSelection(cache, [record], { "7": true });
    expect(cache.get("7")).toBe(record);
  });
});

describe("buildDiscardedEdits", () => {
  const delivered: EntityData = {
    id: "L1",
    returned: 0,
    returnReason: null,
    returnReason$_identifier: null,
    amount: 0,
  };

  it("gives back the delivered values of the user edits and the script writes, with their labels", () => {
    const current: EntityData = {
      ...delivered,
      returned: 3,
      returnReason: "R1",
      returnReason$_identifier: "Damaged",
      obSelected: false,
    };
    expect(buildDiscardedEdits(current, delivered)).toEqual({
      returned: 0,
      returnReason: null,
      returnReason$_identifier: null,
    });
  });

  it("gives back the delivered amount and leaves the selection fields to the deselect reset", () => {
    const current: EntityData = { ...delivered, amount: 5, payment: 5, obSelected: false };
    expect(buildDiscardedEdits(current, delivered)).toEqual({ amount: 0 });
  });

  it("restores nothing for an unedited row or a row that was never delivered", () => {
    expect(buildDiscardedEdits({ ...delivered }, delivered)).toBeNull();
    expect(buildDiscardedEdits({ ...delivered, returned: 2 }, undefined)).toBeNull();
  });
});

describe("rememberDeliveredRows", () => {
  it("keeps the delivered values although a cell edit writes on the row object later", () => {
    const delivered = new Map<string, EntityData>();
    const row: EntityData = { id: "L1", returned: 0 };
    rememberDeliveredRows(delivered, [row]);
    row.returned = 4;
    expect(buildDiscardedEdits(row, delivered.get("L1"))).toEqual({ returned: 0 });
  });

  it("does not take the values of a later delivery of the same row", () => {
    const delivered = new Map<string, EntityData>();
    rememberDeliveredRows(delivered, [{ id: "L1", returned: 0 }]);
    rememberDeliveredRows(delivered, [
      { id: "L1", returned: 4 },
      { id: "L2", returned: 1 },
    ]);
    expect(delivered.get("L1")).toEqual({ id: "L1", returned: 0 });
    expect(delivered.get("L2")).toEqual({ id: "L2", returned: 1 });
  });
});

describe("applyEditToRows", () => {
  const makeRecord = (overrides?: Partial<EntityData>): EntityData => ({ id: "1", ...overrides }) as EntityData;

  it("merges changes into the matching row and keeps other rows' identity", () => {
    const r1 = makeRecord({ id: "1", settlementAmount: 1 });
    const r2 = makeRecord({ id: "2", settlementAmount: 2 });
    const result = applyEditToRows([r1, r2], "1", { settlementAmount: 99 });
    expect(result[0]).toEqual({ id: "1", settlementAmount: 99 });
    expect(result[0]).not.toBe(r1);
    expect(result[1]).toBe(r2);
  });

  it("matches the row by String(id) for non-string ids", () => {
    const record = makeRecord({ id: 7 as unknown as string, settlementAmount: 1 });
    const result = applyEditToRows([record], 7, { settlementAmount: 5 });
    expect(result[0].settlementAmount).toBe(5);
  });

  it("returns an equivalent array with no row mutated when no id matches", () => {
    const r1 = makeRecord({ id: "1", settlementAmount: 1 });
    const result = applyEditToRows([r1], "missing", { settlementAmount: 99 });
    expect(result[0]).toBe(r1);
  });
});

describe("applyButtonOwnerViewTabId", () => {
  // Classic OBPickAndExecuteGrid.transformRequest sends the owner tab's id so backend
  // HQL transformers pick the right query branch; we mirror it only when an owner tab
  // with an id exists (otherwise the P&E grid comes back empty).
  const tab = (id: unknown) => ({ id }) as unknown as Parameters<typeof applyButtonOwnerViewTabId>[1];

  it("sets buttonOwnerViewTabId from the origin tab id when present", () => {
    const options: Record<string, unknown> = { tabId: "grid-tab" };
    applyButtonOwnerViewTabId(options, tab("owner-tab"));
    expect(options.buttonOwnerViewTabId).toBe("owner-tab");
    expect(options.tabId).toBe("grid-tab");
  });

  it("does not add the key when originTab is undefined", () => {
    const options: Record<string, unknown> = { tabId: "grid-tab" };
    applyButtonOwnerViewTabId(options);
    expect(options).not.toHaveProperty("buttonOwnerViewTabId");
  });

  it("does not add the key when originTab has a falsy id", () => {
    const options: Record<string, unknown> = {};
    applyButtonOwnerViewTabId(options, tab(""));
    expect(options).not.toHaveProperty("buttonOwnerViewTabId");
  });
});

describe("publishDeliveredRows", () => {
  it("makes the delivered rows the read store before any script reacts to them", () => {
    const previous = [{ id: "old-1" }, { id: "old-2" }] as EntityData[];
    const delivered = [{ id: "new-1" }] as EntityData[];
    const readStore = { current: { rows: previous } };
    const localRecordsRef = { current: previous };

    publishDeliveredRows(readStore, localRecordsRef, delivered);

    expect(readStore.current.rows).toBe(delivered);
    expect(localRecordsRef.current).toBe(delivered);
  });
});

describe("decideDatasourceSync", () => {
  const row = (id: string): EntityData => ({ id }) as EntityData;

  it("does not sync and leaves the signature untouched before the first fetch completes", () => {
    // The pre-fetch placeholder must never poison the dedup signature, otherwise
    // the genuine (possibly empty) delivery would be deduped away afterwards.
    const decision = decideDatasourceSync([], false, "prev");
    expect(decision.shouldSync).toBe(false);
    expect(decision.signature).toBe("prev");
  });

  it("ignores the placeholder content while gated, even with rows present", () => {
    const decision = decideDatasourceSync([row("1")], false, "");
    expect(decision.shouldSync).toBe(false);
    expect(decision.signature).toBe("");
  });

  it("syncs an empty result set once the first fetch completed (drives the onGridLoad message)", () => {
    const decision = decideDatasourceSync([], true, "");
    expect(decision.shouldSync).toBe(true);
    expect(decision.signature).toBe("[]");
  });

  it("syncs when the delivered content differs from the last signature", () => {
    const decision = decideDatasourceSync([row("1")], true, "[]");
    expect(decision.shouldSync).toBe(true);
    expect(decision.signature).toBe(JSON.stringify([row("1")]));
  });

  it("does not re-sync identical delivered content (dedup)", () => {
    const signature = JSON.stringify([row("1")]);
    const decision = decideDatasourceSync([row("1")], true, signature);
    expect(decision.shouldSync).toBe(false);
    expect(decision.signature).toBe(signature);
  });

  it("does not take the rows emptied for a request in flight as a delivery, and resets the signature", () => {
    const signature = JSON.stringify([row("1")]);
    const waiting = decideDatasourceSync([], true, signature, true);
    expect(waiting.shouldSync).toBe(false);

    const arrived = decideDatasourceSync([row("1")], true, waiting.signature, false);
    expect(arrived.shouldSync).toBe(true);
    expect(arrived.signature).toBe(signature);
  });

  it("syncs an empty result set once its request completed", () => {
    const decision = decideDatasourceSync([], true, JSON.stringify([row("1")]), false);
    expect(decision.shouldSync).toBe(true);
  });

  it("treats undefined records as an empty array", () => {
    const decision = decideDatasourceSync(undefined, true, "");
    expect(decision.shouldSync).toBe(true);
    expect(decision.signature).toBe("[]");
  });
});

describe("findMatchingRecord", () => {
  it("returns undefined for an empty array", () => {
    expect(findMatchingRecord([], "id1")).toBeUndefined();
  });

  it("returns undefined for null/undefined rawRecords", () => {
    expect(findMatchingRecord(null as unknown as never[], "id1")).toBeUndefined();
    expect(findMatchingRecord(undefined as unknown as never[], "id1")).toBeUndefined();
  });

  it("matches by r.id", () => {
    const records = [{ id: "abc" }, { id: "xyz" }];
    expect(findMatchingRecord(records, "abc")).toEqual({ id: "abc" });
  });

  it("matches by r.order", () => {
    const records = [{ id: "1", order: "ORD-001" }];
    expect(findMatchingRecord(records, "ORD-001")).toEqual({ id: "1", order: "ORD-001" });
  });

  it("matches by r.c_order_id._identifier (edge case)", () => {
    const records = [{ id: "1", c_order_id: { _identifier: "SO-999" } }];
    expect(findMatchingRecord(records, "SO-999")).toBeDefined();
  });

  it("never matches a row by its document number, which another document type may share (Classic selects by id)", () => {
    const records = [{ id: "1", documentNo: "1000380", invoiceNo: "1000380", salesOrderNo: "1000380" }];
    expect(findMatchingRecord(records, undefined)).toBeUndefined();
    expect(findMatchingRecord(records, "1000380")).toBeUndefined();
  });

  it("returns undefined when no record matches the context id", () => {
    const records = [{ id: "1", documentNo: "DOC-1" }];
    expect(findMatchingRecord(records, "NOPE")).toBeUndefined();
  });
});

describe("isFieldVisibleForContext", () => {
  // Server-rewritten expression that mirrors what classic UI produces via
  // `DimensionDisplayUtility.computeAccountingDimensionDisplayLogic` for a
  // BPartner field on an APP/Lines tab: visible when either the legacy
  // `$Element_BP` is "Y" (decentralized config) or the per-doctype-level
  // `$Element_BP_<DOCBASETYPE>_L` is "Y" (centralized config).
  const KEY_CENTRALLY = "$IsAcctDimCentrally";
  const KEY_BP_LEGACY = "$Element_BP";
  const KEY_BP_APP_L = "$Element_BP_APP_L";
  const BP_REWRITTEN_EXPR =
    "(context.$IsAcctDimCentrally === 'N' && context.$Element_BP === 'Y') || " +
    "(context.$IsAcctDimCentrally === 'Y' && context['$Element_BP_' + OB.Utilities.getValue(currentValues, \"DOCBASETYPE\") + '_L'] === 'Y')";

  const baseField = {
    name: "BPartner",
    isActive: true,
    displayed: true,
    showInGridView: true,
  };

  it("returns false when isActive is false", () => {
    expect(isFieldVisibleForContext({ ...baseField, isActive: false }, {}, {})).toBe(false);
  });

  it("returns false when displayed is false", () => {
    expect(isFieldVisibleForContext({ ...baseField, displayed: false }, {}, {})).toBe(false);
  });

  it("returns false when showInGridView is false", () => {
    expect(isFieldVisibleForContext({ ...baseField, showInGridView: false }, {}, {})).toBe(false);
  });

  it("returns true when there is no display logic and no grid display logic", () => {
    expect(isFieldVisibleForContext(baseField, {}, {})).toBe(true);
  });

  it("returns false when gridDisplayLogicExpression evaluates to false", () => {
    const field = { ...baseField, gridDisplayLogicExpression: "false" };
    expect(isFieldVisibleForContext(field, {}, {})).toBe(false);
  });

  it("returns true when gridDisplayLogicExpression evaluates to true", () => {
    const field = { ...baseField, gridDisplayLogicExpression: "true" };
    expect(isFieldVisibleForContext(field, {}, {})).toBe(true);
  });

  it("fails open (returns true) when gridDisplayLogicExpression is unparseable", () => {
    const field = { ...baseField, gridDisplayLogicExpression: "this is not valid !!" };
    expect(isFieldVisibleForContext(field, {}, {})).toBe(true);
  });

  it("hides BPartner when centralized mode and per-doctype flag is 'N' (matches classic Product/CostCenter case)", () => {
    const session = {
      [KEY_CENTRALLY]: "Y",
      [KEY_BP_APP_L]: "N",
      [KEY_BP_LEGACY]: "",
    };
    const context = { ...session, DOCBASETYPE: "APP" };
    const field = { ...baseField, gridDisplayLogicExpression: BP_REWRITTEN_EXPR };
    expect(isFieldVisibleForContext(field, session, context)).toBe(false);
  });

  it("shows BPartner when centralized mode and per-doctype flag is 'Y' (matches classic BPartner/Project case)", () => {
    const session = {
      [KEY_CENTRALLY]: "Y",
      [KEY_BP_APP_L]: "Y",
      [KEY_BP_LEGACY]: "",
    };
    const context = { ...session, DOCBASETYPE: "APP" };
    const field = { ...baseField, gridDisplayLogicExpression: BP_REWRITTEN_EXPR };
    expect(isFieldVisibleForContext(field, session, context)).toBe(true);
  });

  it("shows BPartner when decentralized mode and legacy $Element_BP is 'Y'", () => {
    const session = {
      [KEY_CENTRALLY]: "N",
      [KEY_BP_LEGACY]: "Y",
      [KEY_BP_APP_L]: "N",
    };
    const context = { ...session, DOCBASETYPE: "APP" };
    const field = { ...baseField, gridDisplayLogicExpression: BP_REWRITTEN_EXPR };
    expect(isFieldVisibleForContext(field, session, context)).toBe(true);
  });

  it("hides BPartner when decentralized mode and legacy $Element_BP is empty", () => {
    const session = {
      [KEY_CENTRALLY]: "N",
      [KEY_BP_LEGACY]: "",
      [KEY_BP_APP_L]: "Y",
    };
    const context = { ...session, DOCBASETYPE: "APP" };
    const field = { ...baseField, gridDisplayLogicExpression: BP_REWRITTEN_EXPR };
    expect(isFieldVisibleForContext(field, session, context)).toBe(false);
  });

  it("evaluates displayLogicExpression independently of gridDisplayLogicExpression", () => {
    const field = {
      ...baseField,
      displayLogicExpression: "false",
      gridDisplayLogicExpression: "true",
    };
    expect(isFieldVisibleForContext(field, {}, {})).toBe(false);
  });

  describe("applyEditToReadStore", () => {
    const READ_STORE: EntityData[] = [
      { id: "1", amount: 0, outstandingAmount: 2.07 } as unknown as EntityData,
      { id: "2", amount: 0, outstandingAmount: 5 } as unknown as EntityData,
    ];

    it("applies the edit when the read store holds the row and reflects it on read-back", () => {
      const updated = applyEditToReadStore(READ_STORE, "1", { amount: 2.07 });
      expect(updated).not.toBeNull();
      // The script proxy's getEditValues reads the row back by index from this store.
      expect((updated as EntityData[])[0].amount).toBe(2.07);
      // Untouched rows are preserved.
      expect((updated as EntityData[])[1].amount).toBe(0);
    });

    it("returns null for a create-row absent from the read store (row.original-only path)", () => {
      expect(applyEditToReadStore(READ_STORE, "mrt-row-create", { amount: 9 })).toBeNull();
      expect(applyEditToReadStore([], "1", { amount: 9 })).toBeNull();
    });

    it("does not mutate the input rows (returns a fresh array)", () => {
      const updated = applyEditToReadStore(READ_STORE, "1", { amount: 2.07 });
      expect(updated).not.toBe(READ_STORE);
      expect(READ_STORE[0].amount).toBe(0);
    });

    it("accumulates successive writes when each result feeds the next (single-tick distribute loop)", () => {
      // Mirrors the distribute loop: each setEditValue uses the prior result (the
      // synchronously-updated read store) as the next base, so writes do not clobber.
      const afterRow0 = applyEditToReadStore(READ_STORE, "1", { amount: 2.07 });
      const afterRow1 = applyEditToReadStore(afterRow0 as EntityData[], "2", { amount: 5 });
      expect((afterRow1 as EntityData[])[0].amount).toBe(2.07);
      expect((afterRow1 as EntityData[])[1].amount).toBe(5);
    });
  });

  describe("buildValidatorCandidate", () => {
    // The pre-write row a column validator was (wrongly) fed before the fix: a
    // default row whose amount=0 fails a zero-amount validator.
    const ROW_DATA = { id: "1", amount: 0, outstandingAmount: 2.07, writeoff: false };

    it("overlays the pending changes so the written column reflects the new value", () => {
      const candidate = buildValidatorCandidate(ROW_DATA, { amount: 2.07 });
      expect(candidate.amount).toBe(2.07);
    });

    it("preserves untouched columns from the row data", () => {
      const candidate = buildValidatorCandidate(ROW_DATA, { amount: 2.07 });
      expect(candidate.outstandingAmount).toBe(2.07);
      expect(candidate.writeoff).toBe(false);
    });

    it("does not mutate the input row data (returns a fresh object)", () => {
      const candidate = buildValidatorCandidate(ROW_DATA, { amount: 2.07 });
      expect(candidate).not.toBe(ROW_DATA);
      expect(ROW_DATA.amount).toBe(0);
    });

    it("returns a safe copy of the row data when there are no changes", () => {
      const candidate = buildValidatorCandidate(ROW_DATA, {});
      expect(candidate).toEqual(ROW_DATA);
      expect(candidate).not.toBe(ROW_DATA);
    });

    it("makes a zero-amount validator accept the candidate that the pre-write row would have rejected", () => {
      // Mirrors AP.orderInvoiceGridValidation: reject amount===0, accept otherwise.
      const validate = (record: { amount: number }) => record.amount !== 0;
      // Pre-write row → rejected (the bug); candidate with the written value → accepted.
      expect(validate(ROW_DATA)).toBe(false);
      expect(validate(buildValidatorCandidate(ROW_DATA, { amount: 2.07 }) as { amount: number })).toBe(true);
    });
  });

  describe("normalizeScriptCriteria", () => {
    const criterion = { fieldName: "expectedDate", operator: "lessOrEqual", value: "2026-12-31" };

    it("takes the criteria of a Classic advanced criteria, a list or a single criterion", () => {
      expect(normalizeScriptCriteria({ operator: "and", criteria: [criterion] })).toEqual([criterion]);
      expect(normalizeScriptCriteria([criterion])).toEqual([criterion]);
      expect(normalizeScriptCriteria(criterion)).toEqual([criterion]);
    });

    it("has no criteria for an empty value", () => {
      expect(normalizeScriptCriteria(null)).toEqual([]);
    });

    it("drops Classic's dummy criterion, which only forced a new request", () => {
      const dummy = { fieldName: "_dummy", operator: "iEquals", value: 1 };
      expect(normalizeScriptCriteria({ operator: "and", criteria: [criterion, dummy] })).toEqual([criterion]);
      expect(normalizeScriptCriteria(dummy)).toEqual([]);
    });
  });

  describe("column validator errors (Classic: the value is kept and the cell marked)", () => {
    it("marks a rejected column and clears it once a later value is accepted", () => {
      const marked = updateValidatorErrors(new Map(), "R-1", { amount: false });
      expect(isValidatorError(marked, "R-1", "amount")).toBe(true);
      expect(isValidatorError(marked, "R-1", "discount")).toBe(false);

      const cleared = updateValidatorErrors(marked, "R-1", { amount: true });
      expect(cleared.has("R-1")).toBe(false);
    });

    it("validates every row at once, as Classic validateRows: a row completed by another one is cleared", () => {
      const errors = new Map([["R-1", new Set(["outstanding"])]]);
      const results = new Map([
        ["R-1", { outstanding: true }],
        ["R-2", { outstanding: false }],
      ]);
      const updated = updateAllValidatorErrors(errors, results);
      expect(isValidatorError(updated, "R-1", "outstanding")).toBe(false);
      expect(isValidatorError(updated, "R-2", "outstanding")).toBe(true);
      expect(updateAllValidatorErrors(errors, new Map())).toBe(errors);
    });

    it("keeps the user's edits when the datasource echoes a row added or removed in the grid", () => {
      const edited = { id: "R-1", outstanding: 50 };
      const added = { id: "NEW", outstanding: 34.99, _locallyAdded: true };
      const delivered = [added, { id: "R-1", outstanding: 84.99 }];
      expect(mergeLocalRowsEcho(delivered, [edited])).toEqual([added, edited]);
      // A removed row is gone from both: the rest keep their edits.
      expect(mergeLocalRowsEcho([{ id: "R-1", outstanding: 84.99 }], [edited])).toEqual([edited]);
    });

    it("validates all rows again only in grids where rows can be added or removed (Classic neverValidate)", () => {
      expect(revalidatesAllRows({ obuiappCanAdd: true })).toBe(true);
      expect(revalidatesAllRows({ obuiappCanDelete: true })).toBe(true);
      expect(revalidatesAllRows({ obuiappCanAdd: false, obuiappCanDelete: false })).toBe(false);
      expect(revalidatesAllRows(undefined)).toBe(false);
    });

    it("returns the same map when nothing changes", () => {
      const errors = new Map([["R-1", new Set(["amount"])]]);
      expect(updateValidatorErrors(errors, "R-1", { amount: false })).toBe(errors);
      expect(updateValidatorErrors(errors, "R-2", { amount: true })).toBe(errors);
    });

    it("drops the marks of a discarded row, as Classic discardEdits drops its errors", () => {
      const errors = new Map([
        ["R-1", new Set(["amount"])],
        ["R-2", new Set(["quantity"])],
      ]);
      const remaining = withoutRowErrors(errors, "R-1");
      expect(remaining.has("R-1")).toBe(false);
      expect(isValidatorError(remaining, "R-2", "quantity")).toBe(true);
      expect(errors.has("R-1")).toBe(true);
    });

    it("returns the same map when the discarded row has no marks", () => {
      const errors = new Map([["R-1", new Set(["amount"])]]);
      expect(withoutRowErrors(errors, "R-9")).toBe(errors);
    });

    it("blocks Done only for an error in a selected row", () => {
      const errors = new Map([["R-1", new Set(["amount"])]]);
      expect(hasSelectedValidatorErrors(errors, { "R-1": true })).toBe(true);
      expect(hasSelectedValidatorErrors(errors, { "R-2": true })).toBe(false);
    });
  });

  describe("columnOnChangeTargets", () => {
    it("runs the column onChange of every column a user edits", () => {
      expect(columnOnChangeTargets({ amount: 1, discount: 2 }, false)).toEqual(["amount", "discount"]);
    });

    it("runs no column onChange for a script's setEditValue, as Classic", () => {
      expect(columnOnChangeTargets({ amount: 1 }, true)).toEqual([]);
    });
  });

  describe("gridWrapperStateClass", () => {
    it("dims a loading or disabled grid and makes only the disabled one unusable", () => {
      expect(gridWrapperStateClass(false, false)).toBe("opacity-100");
      expect(gridWrapperStateClass(true, false)).toBe("opacity-40 cursor-wait cursor-to-children");
      expect(gridWrapperStateClass(false, true)).toBe("opacity-40 cursor-wait cursor-to-children pointer-events-none");
    });
  });

  describe("selectionSubscriber", () => {
    it("calls the Classic selection function with the script grid, the record and the state", () => {
      const selection = jest.fn();
      const grid = { ID: "grid" } as never;
      selectionSubscriber(selection, () => grid)({ id: "1" } as EntityData, true);
      expect(selection).toHaveBeenCalledWith(grid, { id: "1" }, true);
    });
  });

  describe("addSubscriber", () => {
    it("adds a subscriber and removes only it", () => {
      const other = jest.fn();
      const subscriber = jest.fn();
      const subscribers = [other];
      const remove = addSubscriber(subscribers, subscriber);
      expect(subscribers).toEqual([other, subscriber]);
      remove();
      remove();
      expect(subscribers).toEqual([other]);
    });
  });

  describe("identifyGrid", () => {
    it("gives the grid its OB.OnChangeRegistry id and parameter name", () => {
      const grid = identifyGrid({} as never, {
        registryId: "P$grid",
        parameterName: "grid",
        validators: new Map(),
        onChange: new Map(),
      });
      expect(grid).toMatchObject({ ID: "P$grid", parameterName: "grid" });
    });

    it("leaves the grid as it is without dictionary hooks", () => {
      expect(identifyGrid({} as never, undefined)).toEqual({});
    });
  });

  describe("runColumnValidator", () => {
    it("validates the value being written", () => {
      const validator = jest.fn(() => false);
      const candidate = { id: "1", amount: 5 };
      expect(runColumnValidator(validator, {} as never, candidate, "amount")).toBe(false);
      // The second argument is the Classic validator object, where a script may leave its errorMessage.
      expect(validator).toHaveBeenCalledWith({}, {}, 5, candidate);
    });

    it("does not reject the value when the validator throws", () => {
      const validator = () => {
        throw new Error("boom");
      };
      expect(runColumnValidator(validator, {} as never, { amount: 1 }, "amount")).toBe(true);
    });
  });

  describe("shouldRunColumnValidators", () => {
    it("skips validation for a programmatic write even when validators are registered", () => {
      // Bug repro: distribute/seed setEditValue must NOT be gated (classic never
      // validates programmatic writes), so no spurious rejection/message on open.
      expect(shouldRunColumnValidators(true, false, 1)).toBe(false);
    });

    it("runs validation for an interactive edit with a registered validator", () => {
      expect(shouldRunColumnValidators(false, false, 1)).toBe(true);
    });

    it("skips validation when no validator is registered", () => {
      expect(shouldRunColumnValidators(false, false, 0)).toBe(false);
    });

    it("skips validation during a column-onChange re-entry", () => {
      expect(shouldRunColumnValidators(false, true, 1)).toBe(false);
    });
  });
});

describe("Classic grid edit item (columnName, rowNum)", () => {
  const fields = {
    receivedIn: { hqlName: "receivedIn", columnName: "received_in" },
    realpayment: { hqlName: "realPayment", columnName: "realpayment" },
  } as never;

  it("names the column by its DB column, from the field key or its hqlName", () => {
    expect(classicColumnName(fields, "receivedIn")).toBe("received_in");
    expect(classicColumnName(fields, "realPayment")).toBe("realpayment");
    expect(classicColumnName(fields, "other")).toBe("other");
    expect(classicColumnName(undefined, "other")).toBe("other");
  });

  it("gives the index of the edited row, or undefined for a row the grid does not hold", () => {
    const rows = [{ id: "A" }, { id: "B" }] as never;
    expect(rowIndexOf(rows, { id: "B" })).toBe(1);
    expect(rowIndexOf(rows, { id: "mrt-row-create" })).toBeUndefined();
  });
});

describe("seedDeliveredSelection", () => {
  it("adds only the rows delivered selected, keeping the rest of the selection", () => {
    const selection = new Map([["X", { id: "X" } as never]]);
    seedDeliveredSelection(selection, [
      { id: "A", obSelected: true },
      { id: "B", obSelected: false },
    ] as never);
    expect([...selection.keys()]).toEqual(["X", "A"]);
  });
});

describe("withDbColumnKeys", () => {
  it("adds the DB column key of each written property, as the cell editor writes both", () => {
    const fields = { paidOut: { hqlName: "paidOut", columnName: "paid_out" } } as never;
    expect(withDbColumnKeys(fields, { paidOut: 0, other: 1 })).toEqual({ paidOut: 0, paid_out: 0, other: 1 });
  });
});

describe("withFieldDbColumn", () => {
  const fields = [{ name: "paidOut", hqlName: "paidOut", columnName: "paid_out" }] as never;

  it("adds the DB column of the field the script names", () => {
    expect(withFieldDbColumn(fields, "paidOut", 0)).toEqual({ paidOut: 0, paid_out: 0 });
  });

  it("writes only the given key when no field has another DB column", () => {
    expect(withFieldDbColumn(fields, "amount", 5)).toEqual({ amount: 5 });
    expect(withFieldDbColumn(undefined, "amount", 5)).toEqual({ amount: 5 });
  });
});

describe("withSummaryFooters", () => {
  const columns = [{ id: "Outstanding" }, { id: "Due Date" }, {}];

  it("gives each summarized column a footer cell with its summary", () => {
    const renderFooter = jest.fn((columnId: string, type: string) => `${type} of ${columnId}`);

    const result = withSummaryFooters(columns, { Outstanding: "sum" }, renderFooter) as Array<{
      id?: string;
      Footer?: () => unknown;
    }>;

    expect(result[0].Footer?.()).toBe("sum of Outstanding");
    expect(result[1]).toBe(columns[1]);
    expect(result[2]).toBe(columns[2]);
  });

  it("returns the columns as they are without summaries", () => {
    expect(withSummaryFooters(columns, {}, jest.fn())).toBe(columns);
  });
});
