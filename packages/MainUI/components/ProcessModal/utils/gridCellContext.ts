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

/**
 * Helpers that give a Pick and Execute grid cell the same data as Classic `OBPickAndExecuteGrid`: the value
 * identifier of its row, the row context its selectors and combos are filtered with, and the row values a
 * selection script wrote.
 */

/** Suffix of the property that carries the display label of a foreign key value. */
export const IDENTIFIER_SUFFIX = "$_identifier";

/** Context key with the table of the Pick and Execute tab (Classic `inpPickAndExecuteTableId`). */
export const PICK_AND_EXECUTE_TABLE_PARAM = "inpPickAndExecuteTableId";

const CLASSIC_TRUE = "Y";
const CLASSIC_FALSE = "N";

/** Grid column keys: the property name (`columnName`) and the DB column name (`dbColumnName`). */
export interface GridCellColumn {
  columnName: string;
  dbColumnName?: string;
}

/** Field attributes used to key a value and its identifier. */
export interface GridCellField {
  name?: string;
  hqlName?: string;
  columnName?: string;
  inputName?: string;
}

type RowValues = Record<string, unknown>;

/**
 * Display label of the row value of a cell: the datasource sends it under the property name and an edit writes it
 * under both the property and the DB column name.
 *
 * @param record - Row values
 * @param col - Grid column of the cell
 * @returns The identifier, or undefined when the row has none
 */
export const resolveRowIdentifier = (record: RowValues, col: GridCellColumn): string | undefined => {
  const byProperty = record[`${col.columnName}${IDENTIFIER_SUFFIX}`];
  const identifier = byProperty ?? (col.dbColumnName ? record[`${col.dbColumnName}${IDENTIFIER_SUFFIX}`] : undefined);
  return typeof identifier === "string" ? identifier : undefined;
};

/**
 * Key under which the table-dir cell editor reads the identifier of its value from the field.
 *
 * @param field - Field of the cell
 */
export const getIdentifierFieldKey = (field: GridCellField): string | undefined =>
  field.inputName || field.hqlName || field.columnName || field.name;

/**
 * Field handed to the cell editor of a grid row: it carries the identifier of the row value under the key the editor
 * reads, and drops the field's own `_identifier` (the AD_Field label, e.g. "Returned UOM - Pick / Edit Lines - …"),
 * which the editor would otherwise show as the value of the cell.
 *
 * @param field - Field metadata of the column
 * @param record - Row values
 * @param col - Grid column of the cell
 * @param type - Editor type of the field
 */
export const buildCellEditorField = <F extends GridCellField>(
  field: F,
  record: RowValues,
  col: GridCellColumn,
  type: unknown
): F & Record<string, unknown> => ({
  ...field,
  type,
  _identifier: undefined,
  [`${getIdentifierFieldKey(field)}${IDENTIFIER_SUFFIX}`]: resolveRowIdentifier(record, col),
});

/** Value of a row field as Classic sends it in a context (`createClassicString`): booleans as Y/N, null as "". */
const toClassicContextValue = (value: unknown): unknown => {
  if (value === null) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? CLASSIC_TRUE : CLASSIC_FALSE;
  }
  return value;
};

/** Whether a row value travels in a context: scalars and null, never a missing value nor an object. */
const isContextValue = (value: unknown): boolean =>
  value === null || (value !== undefined && typeof value !== "object");

/** Row value of a field, read by its property name and then by its DB column name. */
const readFieldValue = (record: RowValues, field: GridCellField): unknown => {
  const byProperty = field.hqlName ? record[field.hqlName] : undefined;
  return byProperty ?? (field.columnName ? record[field.columnName] : undefined);
};

/**
 * Context of a grid row, as Classic `OBPickAndExecuteGrid.getContextInfo(rowNum)` builds it for the selectors and
 * combos of its cells: the header context, the table of the Pick and Execute tab and every field of the row keyed by
 * its input name (the row wins over the header).
 *
 * @param record - Row values
 * @param fields - Fields of the Pick and Execute tab
 * @param headerContext - Context of the record the process was launched from
 * @param pickAndExecuteTableId - Table of the Pick and Execute tab
 */
export const buildGridRowContext = (
  record: RowValues,
  fields: readonly GridCellField[],
  headerContext: RowValues,
  pickAndExecuteTableId?: string
): RowValues => {
  const context: RowValues = { ...headerContext };
  if (pickAndExecuteTableId) {
    context[PICK_AND_EXECUTE_TABLE_PARAM] = pickAndExecuteTableId;
  }
  for (const field of fields) {
    const value = readFieldValue(record, field);
    if (field.inputName && isContextValue(value)) {
      context[field.inputName] = toClassicContextValue(value);
    }
  }
  return context;
};

/**
 * Adds a row context to the params of a selector request, as Classic does for a Pick and Execute grid
 * (`isc.addProperties(params, grid.getContextInfo(editRow))`), so the selector where clause resolves header values
 * such as `@inpmWarehouseId@`. Keys the request already has keep their value, and empty or structured values are
 * left out (they would travel as the text "null" or "[object Object]").
 *
 * @param params - Selector request params, completed in place
 * @param context - Row context ({@link buildGridRowContext})
 */
export const addRowContextToParams = (params: RowValues, context: RowValues): void => {
  for (const [key, value] of Object.entries(context)) {
    if (!(key in params) && value !== null && value !== undefined && typeof value !== "object") {
      params[key] = value;
    }
  }
};

/**
 * Values a selection script wrote on a row (Classic `selectionFn` sets `record.x = …`), so the grid commits them like
 * a programmatic edit. A written value without its own identifier drops the identifier of the previous value, so the
 * cell resolves the label of the new one instead of showing a stale one.
 *
 * @param before - Row values before the script ran
 * @param after - The same row after the script ran
 * @returns The changed values, or null when the script wrote nothing
 */
export const collectScriptWrites = (before: RowValues, after: RowValues): RowValues | null => {
  const changes: RowValues = {};
  for (const key of Object.keys(after)) {
    if (!Object.is(before[key], after[key])) {
      changes[key] = after[key];
    }
  }
  for (const key of Object.keys(changes)) {
    const identifierKey = `${key}${IDENTIFIER_SUFFIX}`;
    if (!key.endsWith(IDENTIFIER_SUFFIX) && before[identifierKey] !== undefined && !(identifierKey in changes)) {
      changes[identifierKey] = null;
    }
  }
  return Object.keys(changes).length > 0 ? changes : null;
};
