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

import type { EntityData, Field } from "@workspaceui/api-client/src/api/types";
import type { ColumnOnChange, ColumnValidator } from "@/utils/processes/definition/scriptProxies";
import { buildScriptGridFields, createEmbeddedGridController, resolveColName } from "../WindowReferenceGrid";

const ROWS: EntityData[] = [
  { id: "1", quantity: 2, amount: 20 } as unknown as EntityData,
  { id: "2", quantity: 5, amount: 50 } as unknown as EntityData,
];

const makeController = (hasMoreRecords?: boolean, emitScriptToggle = jest.fn()) => {
  const setColumnFilterValues = jest.fn();
  const setTransformData = jest.fn();
  const setFetchHeld = jest.fn();
  const removeRowAt = jest.fn();
  const recordChangeSubs: Array<(record: EntityData, changes: Record<string, unknown>) => void> = [];
  const selectionToggleSubs: Array<(record: EntityData, state: boolean) => void> = [];
  const columnOnChange = new Map<string, ColumnOnChange>();
  const columnValidator = new Map<string, ColumnValidator>();
  const controller = createEmbeddedGridController(
    () =>
      ({
        rows: ROWS,
        hasMoreRecords,
        refetch: jest.fn(),
        criteria: undefined,
        fields: [{ columnName: "quantity", hqlName: "quantity", inputName: "inpquantity" }],
        handleRowSelection: jest.fn(),
        handleClearSelections: jest.fn(),
        handleRecordChange: jest.fn(),
        setRowActions: jest.fn(),
        emitScriptToggle,
        getColumnFilterValues: () => ({ documentNo: "100" }),
        setColumnFilterValues,
        setTransformData,
        setFetchHeld,
        fetchHeld: true,
        removeRowAt,
      }) as never,
    () => [ROWS[1]],
    {
      dataArrived: [],
      selectionChanged: [],
      recordChange: recordChangeSubs,
      selectionToggle: selectionToggleSubs,
      columnOnChange,
      columnValidator,
    }
  );
  return {
    controller,
    recordChangeSubs,
    selectionToggleSubs,
    columnOnChange,
    columnValidator,
    emitScriptToggle,
    setColumnFilterValues,
    setTransformData,
    setFetchHeld,
    removeRowAt,
  };
};

describe("createEmbeddedGridController", () => {
  it("tells whether the grid still has records to load", () => {
    expect(makeController(true).controller.hasMoreRecords?.()).toBe(true);
    expect(makeController().controller.hasMoreRecords?.()).toBe(false);
  });

  it("registers onRecordChange / onSelectionToggle subscribers into the shared arrays", () => {
    const { controller, recordChangeSubs, selectionToggleSubs } = makeController();
    const recordFn = jest.fn();
    const toggleFn = jest.fn();
    controller.onRecordChange(recordFn);
    controller.onSelectionToggle(toggleFn);
    expect(recordChangeSubs).toContain(recordFn);
    expect(selectionToggleSubs).toContain(toggleFn);
  });

  it("notifies a row a script selects or deselects inside the call, as Classic", () => {
    const { controller, emitScriptToggle } = makeController();

    controller.selectRecord(0);
    controller.deselectRecord(1);

    expect(emitScriptToggle.mock.calls).toEqual([
      [ROWS[0], true],
      [ROWS[1], false],
    ]);
  });

  it("applies the filter editor values a script set, as Classic setFilterEditorCriteria + filterByEditor", () => {
    const { controller, setColumnFilterValues } = makeController();

    expect(controller.getFilterEditorValues?.()).toEqual({ documentNo: "100" });
    controller.setFilterEditorValues?.({ documentNo: "100", paymentMethodName: "Transfer" });
    expect(controller.getFilterEditorValues?.()).toEqual({ documentNo: "100", paymentMethodName: "Transfer" });
    controller.filterByEditor?.();

    expect(setColumnFilterValues).toHaveBeenCalledWith({ documentNo: "100", paymentMethodName: "Transfer" });
  });

  it("hands the grid the transform of the delivered rows", () => {
    const { controller, setTransformData } = makeController();
    const transform = (rows: EntityData[]) => rows;

    controller.setTransformData?.(transform);

    expect(setTransformData).toHaveBeenCalledWith(transform);
  });

  it("holds and releases the grid's requests for a script", () => {
    const { controller, setFetchHeld } = makeController();

    controller.setFetchHeld?.(true);

    expect(setFetchHeld).toHaveBeenCalledWith(true);
    expect(controller.isFetchHeld?.()).toBe(true);
  });

  it("removes the row when a script's removeRecordClick calls Super, and ignores other methods", () => {
    const { controller, removeRowAt } = makeController();

    controller.callDefault?.("removeRecordClick", [1, ROWS[1]]);
    controller.callDefault?.("selectionChanged", [ROWS[1], true]);

    expect(removeRowAt).toHaveBeenCalledTimes(1);
    expect(removeRowAt).toHaveBeenCalledWith(1);
  });

  it("does not register the same subscriber twice", () => {
    const { controller, recordChangeSubs } = makeController();
    const fn = jest.fn();
    controller.onRecordChange(fn);
    controller.onRecordChange(fn);
    expect(recordChangeSubs.filter((f) => f === fn)).toHaveLength(1);
  });

  it("registers per-column onChange / validator into the shared maps", () => {
    const { controller, columnOnChange, columnValidator } = makeController();
    const onChange = jest.fn();
    const validator = jest.fn(() => true);
    controller.setColumnOnChange("quantity", onChange);
    controller.setColumnValidator("quantity", validator);
    expect(columnOnChange.get("quantity")).toBe(onChange);
    expect(columnValidator.get("quantity")).toBe(validator);
  });

  it("getEditedCell accepts a row index and a column name", () => {
    const { controller } = makeController();
    expect(controller.getEditedCell(0, "amount")).toBe(20);
    expect(controller.getEditedCell(1, "quantity")).toBe(5);
  });

  it("getEditedCell tolerates a record and a field object (classic shape)", () => {
    const { controller } = makeController();
    const record = ROWS[1];
    const fieldObject = { columnName: "amount" };
    expect(controller.getEditedCell(record, fieldObject)).toBe(50);
    // hqlName / inputName variants resolve too.
    expect(controller.getEditedCell(0, { hqlName: "quantity" })).toBe(2);
    expect(controller.getEditedCell(0, { inputName: "amount" })).toBe(20);
  });
});

describe("resolveColName", () => {
  const record = { discountsAmount: 3, amount: 20 };

  it("returns a column given as a name", () => {
    expect(resolveColName("amount", record)).toBe("amount");
  });

  it("reads a field object by the record property in its name, as Classic", () => {
    // An HQL table field: its hqlName and columnName differ from the property the rows carry.
    const field = { name: "discountsAmount", hqlName: "discountAmount", columnName: "discountsAmt" };
    expect(resolveColName(field, record)).toBe("discountsAmount");
  });

  it("falls back to the identifier the record has", () => {
    expect(resolveColName({ name: "Amount", hqlName: "amount", columnName: "amount" }, record)).toBe("amount");
  });

  it("takes the first identifier when the record has none of them or there is no record", () => {
    expect(resolveColName({ hqlName: "missing", columnName: "other" }, record)).toBe("missing");
    expect(resolveColName({ columnName: "amount" })).toBe("amount");
    expect(resolveColName({})).toBe("");
  });
});

describe("buildScriptGridFields", () => {
  it("builds Classic grid fields: the property as name and the label as title", () => {
    const tabFields = {
      discountsAmount: { name: "Discount Amount", columnName: "discountsAmt", hqlName: "discountAmount" },
    } as unknown as Record<string, Field>;
    expect(buildScriptGridFields(tabFields)).toEqual([
      { name: "discountsAmount", title: "Discount Amount", columnName: "discountsAmt", hqlName: "discountAmount" },
    ]);
  });

  it("returns no fields for a tab without fields", () => {
    expect(buildScriptGridFields(undefined)).toEqual([]);
  });
});

describe("getFieldByColumnName + getEditedCell over an HQL table", () => {
  it("finds the field by column name and reads the row by its property", () => {
    const rows = [{ id: "1", discountsAmount: 3 }] as unknown as EntityData[];
    const fields = buildScriptGridFields({
      discountsAmount: { name: "Discount Amount", columnName: "discountsAmt", hqlName: "discountAmount" },
    } as unknown as Record<string, Field>);
    const controller = createEmbeddedGridController(
      () => ({ rows, fields }) as never,
      () => [],
      {
        dataArrived: [],
        selectionChanged: [],
        recordChange: [],
        selectionToggle: [],
        columnOnChange: new Map(),
        columnValidator: new Map(),
      }
    );
    const field = controller.getFieldByColumnName("discountsAmt") as Record<string, unknown>;
    expect(field.name).toBe("discountsAmount");
    expect(controller.getEditedCell(0, field)).toBe(3);
  });
});
