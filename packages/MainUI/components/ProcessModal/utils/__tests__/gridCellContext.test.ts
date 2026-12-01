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

import {
  PICK_AND_EXECUTE_TABLE_PARAM,
  addRowContextToParams,
  buildCellEditorField,
  buildGridRowContext,
  collectScriptWrites,
  getIdentifierFieldKey,
  resolveRowIdentifier,
} from "../gridCellContext";

const BIN_ID = "BIN-1";
const BIN_LABEL = "Return bin";
const WAREHOUSE_ID = "WH-1";
const STORAGE_BIN_COLUMN = { columnName: "storageBin", dbColumnName: "M_Locator_ID" };
const STORAGE_BIN_FIELD = {
  name: "Storage Bin",
  hqlName: "storageBin",
  columnName: "M_Locator_ID",
  inputName: "inpmLocatorId",
};
const PENDING_FIELD = { name: "Pending", hqlName: "pending", columnName: "PendingQty", inputName: "inppendingqty" };
const SELECTED_FIELD = {
  name: "Selected",
  hqlName: "obSelected",
  columnName: "OB_Selected",
  inputName: "inpobSelected",
};

describe("resolveRowIdentifier", () => {
  it("reads the identifier under the property name first", () => {
    const record = { storageBin$_identifier: BIN_LABEL, M_Locator_ID$_identifier: "Other" };
    expect(resolveRowIdentifier(record, STORAGE_BIN_COLUMN)).toBe(BIN_LABEL);
  });

  it("falls back to the identifier an edit wrote under the DB column name", () => {
    expect(resolveRowIdentifier({ M_Locator_ID$_identifier: BIN_LABEL }, STORAGE_BIN_COLUMN)).toBe(BIN_LABEL);
  });

  it("returns undefined when the row has no identifier or a cleared one", () => {
    expect(resolveRowIdentifier({}, STORAGE_BIN_COLUMN)).toBeUndefined();
    expect(resolveRowIdentifier({ storageBin$_identifier: null }, { columnName: "storageBin" })).toBeUndefined();
  });
});

describe("getIdentifierFieldKey", () => {
  it("prefers the input name, then the property, the column and the field name", () => {
    expect(getIdentifierFieldKey(STORAGE_BIN_FIELD)).toBe("inpmLocatorId");
    expect(getIdentifierFieldKey({ hqlName: "storageBin", columnName: "M_Locator_ID" })).toBe("storageBin");
    expect(getIdentifierFieldKey({ columnName: "M_Locator_ID" })).toBe("M_Locator_ID");
    expect(getIdentifierFieldKey({ name: "Storage Bin" })).toBe("Storage Bin");
  });
});

describe("buildCellEditorField", () => {
  const metadataField = { ...STORAGE_BIN_FIELD, _identifier: "Storage Bin - Pick / Edit Lines - RM Receipt" };

  it("carries the row identifier and drops the AD_Field identifier", () => {
    const field = buildCellEditorField(
      metadataField,
      { storageBin$_identifier: BIN_LABEL },
      STORAGE_BIN_COLUMN,
      "tabledir"
    );

    expect(field.inpmLocatorId$_identifier).toBe(BIN_LABEL);
    expect(field._identifier).toBeUndefined();
    expect(field.type).toBe("tabledir");
    expect(field.name).toBe("Storage Bin");
  });

  it("leaves an empty cell without a label", () => {
    const field = buildCellEditorField(metadataField, {}, STORAGE_BIN_COLUMN, "tabledir");

    expect(field.inpmLocatorId$_identifier).toBeUndefined();
    expect(field._identifier).toBeUndefined();
  });
});

describe("buildGridRowContext", () => {
  const fields = [STORAGE_BIN_FIELD, PENDING_FIELD, SELECTED_FIELD, { name: "No input", hqlName: "noInput" }];

  it("keys the row values by input name over the header context, with the Pick and Execute table", () => {
    const context = buildGridRowContext(
      { storageBin: BIN_ID, pending: 2, obSelected: true, noInput: "x" },
      fields,
      { inpmWarehouseId: WAREHOUSE_ID, inpmLocatorId: "HEADER-BIN" },
      "TABLE-1"
    );

    expect(context).toEqual({
      inpmWarehouseId: WAREHOUSE_ID,
      inpmLocatorId: BIN_ID,
      inppendingqty: 2,
      inpobSelected: "Y",
      [PICK_AND_EXECUTE_TABLE_PARAM]: "TABLE-1",
    });
  });

  it("reads a value by DB column name and sends Classic strings for null and false", () => {
    const context = buildGridRowContext({ M_Locator_ID: null, obSelected: false }, fields, {});

    expect(context).toEqual({ inpmLocatorId: "", inpobSelected: "N" });
  });

  it("leaves out missing and structured values", () => {
    const context = buildGridRowContext({ storageBin: { id: BIN_ID } }, fields, {});

    expect(context).toEqual({});
  });
});

describe("addRowContextToParams", () => {
  it("adds the scalar context keys the params do not have", () => {
    const params: Record<string, unknown> = { inpTabId: "PE-TAB", _selectorDefinitionId: "SEL" };

    addRowContextToParams(params, {
      inpTabId: "HEADER-TAB",
      inpmWarehouseId: WAREHOUSE_ID,
      inpcOrderId: null,
      inpLines: [1],
      inpqty: 0,
    });

    expect(params).toEqual({
      inpTabId: "PE-TAB",
      _selectorDefinitionId: "SEL",
      inpmWarehouseId: WAREHOUSE_ID,
      inpqty: 0,
    });
  });
});

describe("collectScriptWrites", () => {
  it("returns null when the script wrote nothing", () => {
    const record = { id: "1", receiving: 2 };

    expect(collectScriptWrites({ ...record }, record)).toBeNull();
  });

  it("returns the written values and drops the stale identifier of a changed reference", () => {
    const before = { id: "1", receiving: null, storageBin: "OLD", storageBin$_identifier: "Old bin" };
    const after = { ...before, receiving: 2, storageBin: BIN_ID };

    expect(collectScriptWrites(before, after)).toEqual({
      receiving: 2,
      storageBin: BIN_ID,
      storageBin$_identifier: null,
    });
  });

  it("keeps an identifier the script wrote with its value", () => {
    const before = { id: "1", storageBin: null, storageBin$_identifier: "" };
    const after = { ...before, storageBin: BIN_ID, storageBin$_identifier: BIN_LABEL };

    expect(collectScriptWrites(before, after)).toEqual({ storageBin: BIN_ID, storageBin$_identifier: BIN_LABEL });
  });

  it("includes a new property the script added", () => {
    const before = { id: "1" };

    expect(collectScriptWrites(before, { id: "1", returnReason: "R-1" })).toEqual({ returnReason: "R-1" });
  });
});
