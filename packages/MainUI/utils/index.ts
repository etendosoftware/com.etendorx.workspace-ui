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

import {
  type EntityData,
  type Field,
  FieldType,
  FormMode,
  type Tab,
  type WindowMetadata,
} from "@workspaceui/api-client/src/api/types";
import { FIELD_REFERENCE_CODES } from "./form/constants";
import { buildSavePayload } from "@/components/Table/utils/saveOperations";
import { buildTabExtraProperties } from "@/utils/table/extraProperties";
import { buildProcessPreferenceContext } from "@/utils/preferences/classicPreferences";

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const getFieldReference = (reference?: string): FieldType => {
  switch (reference) {
    case FIELD_REFERENCE_CODES.STRING.id:
    case FIELD_REFERENCE_CODES.MEMO.id:
    case FIELD_REFERENCE_CODES.TEXT_LONG.id:
    case FIELD_REFERENCE_CODES.LINK.id:
    case FIELD_REFERENCE_CODES.PRODUCT_CHARACTERISTICS.id:
      return FieldType.TEXT;
    case FIELD_REFERENCE_CODES.TABLE_DIR_19.id:
    case FIELD_REFERENCE_CODES.PRODUCT.id:
    case FIELD_REFERENCE_CODES.SELECTOR.id:
    case FIELD_REFERENCE_CODES.SELECTOR_AS_LINK.id:
    case FIELD_REFERENCE_CODES.TABLE_DIR_18.id:
    case FIELD_REFERENCE_CODES.ASSIGNMENT.id:
    case FIELD_REFERENCE_CODES.TREE_REFERENCE.id:
      return FieldType.TABLEDIR;
    case FIELD_REFERENCE_CODES.DATE.id:
      return FieldType.DATE;
    case FIELD_REFERENCE_CODES.DATETIME.id:
    case FIELD_REFERENCE_CODES.ABSOLUTE_DATETIME.id:
      return FieldType.DATETIME;
    case FIELD_REFERENCE_CODES.BOOLEAN.id:
      return FieldType.BOOLEAN;
    case FIELD_REFERENCE_CODES.INTEGER.id:
    case FIELD_REFERENCE_CODES.NUMERIC.id:
    case FIELD_REFERENCE_CODES.DECIMAL.id:
      return FieldType.NUMBER;
    case FIELD_REFERENCE_CODES.QUANTITY_22.id:
    case FIELD_REFERENCE_CODES.QUANTITY_29.id:
      return FieldType.QUANTITY;
    case FIELD_REFERENCE_CODES.LIST_17.id:
    case FIELD_REFERENCE_CODES.LIST_13.id:
      return FieldType.LIST;
    case FIELD_REFERENCE_CODES.TIME.id:
    case FIELD_REFERENCE_CODES.ABSOLUTE_TIME.id:
      return FieldType.TIME;
    case FIELD_REFERENCE_CODES.BUTTON.id:
      return FieldType.BUTTON;
    case FIELD_REFERENCE_CODES.SELECT_30.id:
      return FieldType.SELECT;
    case FIELD_REFERENCE_CODES.WINDOW.id:
      return FieldType.WINDOW;
    case FIELD_REFERENCE_CODES.IMAGE.id:
      return FieldType.IMAGE;
    default:
      return FieldType.TEXT;
  }
};

export const sanitizeValue = (value: unknown, field?: Field) => {
  const reference = getFieldReference(field?.column?.reference);

  // Special handling for known numeric fields by name
  if (field?.inputName === "consumptionDays" || field?.name === "consumptionDays") {
    if (value === null || value === undefined || value === "") {
      return null;
    }
    const numericValue = Number(value);
    return Number.isNaN(numericValue) ? value : numericValue;
  }

  if (reference === FieldType.DATE) {
    return value ? String(value).split("-").toReversed().join("-") : null;
  }

  if (reference === FieldType.QUANTITY || reference === FieldType.NUMBER) {
    // For numeric fields, preserve numeric values
    if (value === null || value === undefined || value === "") {
      return null;
    }
    const numericValue = Number(value);
    return Number.isNaN(numericValue) ? value : numericValue;
  }

  const stringValue = String(value);

  const valueMap = {
    true: "Y",
    false: "N",
    null: null,
  } as const;

  const safeValue = Object.prototype.hasOwnProperty.call(valueMap, stringValue)
    ? valueMap[stringValue as keyof typeof valueMap]
    : value;

  return safeValue;
};

/**
 * Converts form values to API payload using field inputName mappings.
 *
 * Transforms form data from field-centric names (hqlName, columnName)
 * to the inputName format expected by Etendo ERP backend APIs.
 *
 * ## Transformations:
 * - Maps field values to corresponding `field.inputName` key
 * - For property fields (those with `column.propertyPath`), uses the
 *   `inp_propertyField_{columnName}_{propertyPath}` key format that
 *   FormInitializationComponent expects
 * - Converts `documentAction` → `DocAction`
 * - Sanitizes boolean values to Y/N format
 * - Handles numeric field conversions
 *
 * @param values - Form values record (key: field identifier, value: field value)
 * @param fields - Optional field definitions for inputName lookup and type conversion
 * @returns Record with inputName keys ready for API submission, or null if no values
 *
 * @example
 * const formValues = { businessPartner: "123", isActive: true };
 * const payload = buildPayloadByInputName(formValues, tabFields);
 * // Returns: { inpcBpartnerId: "123", inpisactive: "Y" }
 */
export const buildPayloadByInputName = (values?: Record<string, unknown> | null, fields?: Record<string, Field>) => {
  if (!values) return null;

  return Object.entries(values).reduce(
    (acc, [key, value]) => {
      const field = fields?.[key];
      let newKey = field?.inputName ?? key;

      // For property fields, override the inputName with the correct format expected by
      // FormInitializationComponent's setValuesInRequest method.
      // Property fields read a property from a related entity (e.g. documentType.docBaseType).
      // The FIC expects the key: inp_propertyField_{columnName}_{propertyPath}
      //
      // NOTE: This requires the metadata module to expose `propertyPath` in the field's
      // `column` object for fields where AD_Column.Property_Path is set.
      if (field?.column?.propertyPath) {
        newKey = field.inputName; // "inp_propertyField_type_Type"
      }

      // Transform documentAction to DocAction and inpporeference to POReference
      if (key === "documentAction" || newKey === "documentAction") {
        newKey = "DocAction";
      } else if (key === "inpporeference" || newKey === "inpporeference") {
        newKey = "POReference";
      }

      // Special handling for known numeric fields when field metadata is not available
      if (!field && (key === "consumptionDays" || newKey === "consumptionDays")) {
        if (value === null || value === undefined || value === "") {
          acc[newKey] = null;
        } else {
          const numericValue = Number(value);
          acc[newKey] = Number.isNaN(numericValue) ? value : numericValue;
        }
      } else {
        acc[newKey] = sanitizeValue(value, field);
      }

      return acc;
    },
    {} as Record<string, unknown>
  );
};

const fieldReference = (fieldName: string) => `(currentValues["${fieldName}"] ?? context["${fieldName}"])`;

// Classic spells "not equal to" three ways: !, ^ and -. After a field reference, followed by a quoted literal or
// another field, ^ and - are the same operator as !. Plain arithmetic (@Qty@-1) and anything that is not
// right after a field reference is left alone.
const NOT_EQUALS_ALIAS_PATTERN = /(@[#$]?[a-zA-Z_]\w*@)\s*[\^-]\s*(?=['"@])/g;

/**
 * Name of the helper `compileExpression` defines for the expressions: it returns undefined for an empty value
 * ("" or null) and the value itself for any other.
 */
export const EMPTY_AS_UNDEFINED_FUNCTION = "emptyAsUndefined";

// A field read compared with the literal undefined, in the two ways it can be written. Two simple patterns, as one
// that holds both is too complex to read: the read the parser writes for `@Name@`, and the one the expressions
// spell as `context.Name` or `context["Name"]`.
const PARSED_FIELD_COMPARED_WITH_UNDEFINED_PATTERN =
  /(\((?:currentValues|context)\[[^\]]+\] \?\? (?:currentValues|context)\[[^\]]+\]\))\s*([!=]==?)\s*undefined\b/g;
const CONTEXT_FIELD_COMPARED_WITH_UNDEFINED_PATTERN =
  /((?:currentValues|context)(?:\.[$\w]+|\["[^"\]]+"\]|\['[^'\]]+'\]))\s*([!=]==?)\s*undefined\b/g;

/**
 * Transforms Etendo dynamic expression syntax to valid JavaScript code.
 *
 * This function converts Etendo/OB expression syntax used in displayLogic,
 * readOnlyLogic, and defaultValue fields into executable JavaScript expressions.
 *
 * ## Supported Transformations:
 *
 * ### Field References (`@field@` syntax)
 * - `@fieldName@` → `(currentValues["fieldName"] || context["fieldName"])`
 * - `@#AD_Org_ID@` → `(currentValues["#AD_Org_ID"] || context["#AD_Org_ID"])` (session variables)
 * - `@$C_Currency_ID@` → `(currentValues["$C_Currency_ID"] || context["$C_Currency_ID"])` (special context)
 *
 * ### Comparison Operators
 * - `@field@!'Y'` → `...!='Y'` (legacy negation syntax)
 * - `@field@='Y'` → `...=='Y'` (single = converted to ==)
 *
 * ### Not-equals aliases
 * - `@field@^'A'` and `@field@-'A'` → same as `@field@!'A'` (Classic reads `^` and `-` as "not equal to",
 *   exactly like `!`; `@field@^@other@` compares against another field). Without this translation
 *   JavaScript would read `^` as bitwise XOR and `-` as a subtraction.
 *
 * ### Legacy OB Utilities
 * - `OB.Utilities.getValue(obj, 'prop')` → `obj["prop"]`
 *
 * @param expr - The Etendo expression string to transform
 * @returns JavaScript expression string ready for Function() compilation
 *
 * @example
 * // Field reference
 * parseDynamicExpression("@isActive@='Y'")
 * // Returns: '(currentValues["isActive"] || context["isActive"])=="Y"'
 *
 * @example
 * // Session variable with # prefix
 * parseDynamicExpression("@#AD_Org_ID@")
 * // Returns: '(currentValues["#AD_Org_ID"] || context["#AD_Org_ID"])'
 */
export const parseDynamicExpression = (expr: string) => {
  // Transform @field_name@ syntax to valid JavaScript references
  // Supports: @fieldName@, @#sessionVar@, @$contextVar@
  // Transform logical operators (SQL-like to JS)
  // Replace & with && (unless it's already &&)
  // Replace | with || (unless it's already ||)
  const exprLogic = expr.replace(/(?<!&)&(?!&)/g, "&&").replace(/(?<!\|)\|(?!\|)/g, "||");

  // ^ and - are written as ! so they go through the same translations below.
  const exprAliased = exprLogic.replace(NOT_EQUALS_ALIAS_PATTERN, "$1!");

  // Handle @Var1@!@Var2@ pattern (inequality between two field references, no spaces).
  // e.g. @INVENTORYSTATUS@!@To_State_ID@ -> @INVENTORYSTATUS@ != @To_State_ID@
  const exprNormalized = exprAliased.replace(/@([#$]?[a-zA-Z_]\w*)@!@([#$]?[a-zA-Z_]\w*)@/g, "@$1@ != @$2@");

  // Transform @field_name@ syntax to valid JavaScript references
  // Supports: @fieldName@, @#sessionVar@, @$contextVar@
  // Use ?? (nullish coalescing) so falsy-but-valid values like 0, false, "" are not
  // shadowed by the context fallback — only null/undefined fall through.
  let expr0 = exprNormalized.replace(/@([#$]?[a-zA-Z_]\w*)@/g, (_, fieldName) => {
    return fieldReference(fieldName);
  });

  // Transform legacy Etendo/OB '!' comparison to '!=' (e.g., @Col@!'Y' -> ...!='Y')
  // Only apply after a closing delimiter (], ), ', ") that follows a field ref or literal.
  // This avoids corrupting logical negation like !(condition) → invalid !=(condition).
  expr0 = expr0.replace(/([)'"\]])!([^=])/g, "$1!=$2");

  // Transform space-surrounded '!' to '!=' (e.g. @Col@ ! @Col2@)
  expr0 = expr0.replace(/\s!\s/g, " != ");

  // Transform Etendo comparison operators to JavaScript
  // Convert single = to == for comparison (avoiding conflicts with assignment)
  const expr1 = expr0.replace(/([^=!<>])=([^=])/g, "$1==$2");

  const expr2 = expr1.replace(/OB\.Utilities\.getValue\((\w+),\s*["']([^"']+)["']\)/g, (_, obj, prop) => {
    return `${obj}["${prop}"]`;
  });

  const expr3 = expr2.replace(/context\.(\$?\w+)/g, (_, prop) => {
    return `context.${prop}`;
  });

  const expr4 = expr3.replace(/context\[\s*(['"])([^"'\]]+)\1\s*\]/g, (_, quote, prop) => {
    return `context[${quote}${prop}${quote}]`;
  });

  let expr5 = expr4.replace(/context\[\s*(['"])(.*?)\1\s*\]/g, (_, quote, key) => {
    return `context[${quote}${key}${quote}]`;
  });

  // Handle boolean comparisons against normalized 'Y'/'N' values
  // e.g. context.IsSummary === false  ->  context.IsSummary === 'N'
  // e.g. context.IsSold === true      ->  context.IsSold === 'Y'
  expr5 = expr5
    .replace(/===\s*false\b/g, "=== 'N'")
    .replace(/===\s*true\b/g, "=== 'Y'")
    .replace(/!==\s*false\b/g, "!== 'N'")
    .replace(/!==\s*true\b/g, "!== 'Y'")
    .replace(/==\s*false\b/g, "== 'N'")
    .replace(/==\s*true\b/g, "== 'Y'")
    .replace(/!=\s*false\b/g, "!= 'N'")
    .replace(/!=\s*true\b/g, "!= 'Y'");

  // Stub OB.getFilterExpression calls as they require server-side execution
  const expr6 = expr5.replace(/OB\.getFilterExpression\s*\([^)]*\)/g, "null");

  // Classic treats an empty field as "undefined", so a comparison of a field with undefined reads it that way
  const emptyAsUndefined = `${EMPTY_AS_UNDEFINED_FUNCTION}($1) $2 undefined`;
  return expr6
    .replace(PARSED_FIELD_COMPARED_WITH_UNDEFINED_PATTERN, emptyAsUndefined)
    .replace(CONTEXT_FIELD_COMPARED_WITH_UNDEFINED_PATTERN, emptyAsUndefined);
};

export const buildQueryString = ({
  mode,
  windowMetadata,
  tab,
}: {
  windowMetadata?: WindowMetadata;
  tab: Tab;
  mode: FormMode;
}) => {
  const extraProperties = buildTabExtraProperties(tab.fields);

  return new URLSearchParams({
    windowId: String(windowMetadata?.id || tab.window || ""),
    tabId: String(tab.id),
    moduleId: String(tab.module),
    _operationType: mode === FormMode.NEW ? "add" : "update",
    _noActiveFilter: String(true),
    sendOriginalIDBack: String(true),
    _extraProperties: extraProperties,
    Constants_FIELDSEPARATOR: "$",
    _className: "OBViewDataSource",
    Constants_IDENTIFIER: "_identifier",
    isc_dataFormat: "json",
  });
};

// Extension module fields (columnName starts with "em_") wrap a standard column.
// e.g. etcrmCBpartner (em_etcrm_c_bpartner_id) wraps businessPartner (c_bpartner_id).
// The standard field may be hidden and carry an empty value, but the DB constraint
// requires it. Copy the extension value to the standard field when the latter is empty.
const applyExtensionFieldMappings = (filteredValues: EntityData, fields: Record<string, Field>): void => {
  const fieldsByColumnName = Object.values(fields).reduce(
    (acc, f) => {
      if (f.columnName) acc[f.columnName.toLowerCase()] = f;
      return acc;
    },
    {} as Record<string, Field>
  );

  for (const field of Object.values(fields)) {
    const colName = field.columnName?.toLowerCase();
    if (!colName?.startsWith("em_")) continue;
    const match = colName.match(/^em_[a-z0-9]+_(.+)$/);
    if (!match) continue;
    const standardField = fieldsByColumnName[match[1]];
    if (!standardField) continue;
    const extValue = filteredValues[field.hqlName];
    const stdValue = filteredValues[standardField.hqlName];
    const stdIsEmpty = stdValue === "" || stdValue === null || stdValue === undefined;
    if (extValue && stdIsEmpty) {
      filteredValues[standardField.hqlName] = extValue;
    }
  }
};

export const buildFormPayload = ({
  values,
  oldValues,
  mode,
  csrfToken,
  tab,
}: {
  values: EntityData;
  oldValues?: EntityData;
  mode: FormMode;
  csrfToken: string;
  tab?: Tab;
}) => {
  const payload = buildSavePayload({ values, oldValues, mode, csrfToken, tab });

  if (tab?.fields) {
    applyExtensionFieldMappings(payload.data, tab.fields);
  }

  return payload;
};

const parseJavaFormatPattern = (pattern: string): { min: number; max: number } => {
  const decimalIndex = pattern.indexOf(".");
  if (decimalIndex === -1) return { min: 0, max: 0 };
  const decimalPart = pattern.slice(decimalIndex + 1);
  const min = (decimalPart.match(/0/g) ?? []).length;
  return { min, max: decimalPart.length };
};

export const getNumericFormatOptions = (
  reference?: string,
  valueFormat?: string | null
): { minimumFractionDigits: number; maximumFractionDigits: number } => {
  if (valueFormat) {
    const { min, max } = parseJavaFormatPattern(valueFormat);
    return { minimumFractionDigits: min, maximumFractionDigits: max };
  }
  switch (reference) {
    case "12": // Amount
    case "800008": // Decimal
      return { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    case "800019": // Rate
      return { minimumFractionDigits: 2, maximumFractionDigits: 10 };
    case "22": // Quantity
    case "29": // Quantity
      return { minimumFractionDigits: 0, maximumFractionDigits: 2 };
    case "11": // Integer
      return { minimumFractionDigits: 0, maximumFractionDigits: 0 };
    default:
      return { minimumFractionDigits: 0, maximumFractionDigits: 2 };
  }
};

export const formatNumber = (value: number, locale?: string, reference?: string, valueFormat?: string | null) =>
  new Intl.NumberFormat(
    (locale ?? navigator.language).replace("_", "-"),
    getNumericFormatOptions(reference, valueFormat)
  ).format(value);

export const formatTime = (input: string | Date): string => {
  const date = typeof input === "string" ? new Date(input) : input;
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const hoursStr = hours < 10 ? `0${hours}` : hours.toString();
  const minutesStr = minutes < 10 ? `0${minutes}` : minutes.toString();

  return `${hoursStr}:${minutesStr}`;
};

export const getMessageType = (sender: string) => {
  if (sender === "error") {
    return "error";
  }
  if (sender === "user") {
    return "right-user";
  }
  return "left-user";
};

export const formatLabel = (label: string, count?: number): string | undefined => {
  if (label.includes("%s") && count !== undefined) {
    return label.replace("%s", String(count));
  }
  return undefined;
};

/** Names of the key column of a tab, case-sensitive: in the database and as input. */
export const getTabKeyNames = (tab: Tab) => {
  const entityKeyColumn = Object.values(tab.fields || {}).find((field) => field?.column?.keyColumn);
  return {
    keyColumnName: entityKeyColumn?.columnName || `${tab.entityName}_ID`,
    inpKeyName: entityKeyColumn?.inputName || `inp${tab.entityName}_ID`,
  };
};

/**
 * The launching tab's standard context, as Classic `OBStandardView.getContextInfo()`
 * sends it (its `standardProperties` plus the key column): the tab, window and table
 * ids, the key column names and the record id under the key column's DB name
 * (case-sensitive, e.g. `Fin_Financial_Account_ID`) and input name.
 */
export const buildTabStandardContext = (record: Record<string, unknown>, tab: Tab) => {
  const { keyColumnName, inpKeyName } = getTabKeyNames(tab);

  return {
    inpTabId: String(tab.id),
    inpwindowId: String(tab.window),
    inpTableId: String(tab.table),
    inpkeyColumnId: keyColumnName,
    keyProperty: "id",
    inpKeyName: inpKeyName,
    keyColumnName: keyColumnName,
    keyPropertyType: "_id_13",
    [keyColumnName]: record.id,
    [inpKeyName]: record.id,
  };
};

export const buildProcessPayload = (
  record: Record<string, unknown>,
  tab: Tab,
  processDefaults: Record<string, unknown> = {},
  userInput: Record<string, unknown> = {}
) => {
  // Base record values with input name mapping
  const recordValues = buildPayloadByInputName(record, tab.fields);

  // System context fields that are needed for process execution
  const systemContext = {
    // Window/Tab metadata
    [`inp${tab.entityName?.replace(/^C_/, "")?.toLowerCase() || "record"}Id`]: record.id,
    ...buildTabStandardContext(record, tab),

    // Process execution fields
    PromotionsDefined: "N",
    IsReversalDocument: "N",
    DOCBASETYPE: record.docBaseType || "",
    VoidAutomaticallyCreated: 0,
    ...buildProcessPreferenceContext(tab.window),

    // Accounting dimension display logic
    ACCT_DIMENSION_DISPLAY: "",
    $IsAcctDimCentrally: "Y",

    // Element context fields (these come from accounting configuration)
    $Element_BP: record.cBpartnerId ? "Y" : "",
    $Element_OO: record.adOrgId ? "Y" : "",
    $Element_PJ: record.cProjectId ? "Y" : "",
    $Element_CC: record.cCostcenterId ? "Y" : "",
    $Element_MC: record.mCostcenterId ? "Y" : "",
    $Element_U1: record.user1Id ? "Y" : "",
    $Element_U2: record.user2Id ? "Y" : "",

    // Document-specific element visibility
    $Element_BP_ARI_H: "Y",
    $Element_OO_ARI_H: "Y",
    $Element_PJ_ARI_H: "Y",
    $Element_CC_ARI_H: "",
    $Element_U1_ARI_H: "N",
    $Element_U2_ARI_H: "N",
  };

  // Combine all payload parts
  return {
    ...recordValues, // Record data with proper input names
    ...systemContext, // System context and metadata
    ...processDefaults, // Process defaults from server
    ...userInput, // User input from form
  };
};

/**
 * Builds a query string for single record deletion operations in the Etendo ERP system.
 * This function creates the necessary URL parameters required by the OBViewDataSource
 * to perform a delete operation on a specific record within a tab context.
 *
 * @param {Object} params - The parameters object for building the delete query string
 * @param {WindowMetadata} [params.windowMetadata] - Optional window metadata containing window information
 * @param {Tab} params.tab - The tab object containing tab configuration and metadata
 * @param {string} params.recordId - The unique identifier of the record to be deleted
 * @returns {URLSearchParams} A URLSearchParams object containing all necessary parameters for the delete operation
 *
 * @example
 * // Delete a business partner record
 * const deleteParams = buildSingleDeleteQueryString({
 *   windowMetadata: { id: '123' },
 *   tab: { id: '456', module: '0', window: '123' },
 *   recordId: 'C_BPartner_789'
 * });
 *
 * @example
 * // Delete without window metadata (uses tab.window fallback)
 * const deleteParams = buildSingleDeleteQueryString({
 *   tab: { id: '456', module: '0', window: '123' },
 *   recordId: 'C_Invoice_ABC123'
 * });
 */
export const buildSingleDeleteQueryString = ({
  windowMetadata,
  tab,
  recordId,
}: {
  windowMetadata?: WindowMetadata;
  tab: Tab;
  recordId: string;
}) =>
  new URLSearchParams({
    windowId: String(windowMetadata?.id || tab.window || ""),
    tabId: String(tab.id),
    moduleId: String(tab.module || "0"),
    _operationType: "remove",
    _noActiveFilter: "true",
    sendOriginalIDBack: "true",
    _extraProperties: "",
    Constants_FIELDSEPARATOR: "$",
    _className: "OBViewDataSource",
    Constants_IDENTIFIER: "_identifier",
    id: recordId,
    _textMatchStyle: "substring",
    _componentId: "isc_OBViewGrid_0",
    _dataSource: "isc_OBViewDataSource_0",
    isc_metaDataPrefix: "_",
    isc_dataFormat: "json",
  });

export const buildDeletePayload = ({
  recordId,
  csrfToken,
}: {
  recordId: string;
  csrfToken: string;
}) => ({
  dataSource: "isc_OBViewDataSource_0",
  operationType: "remove",
  componentId: "isc_OBViewGrid_0",
  data: { id: recordId },
  csrfToken,
});

export const buildRequestOptions = (
  values: EntityData,
  initialState: EntityData,
  mode: FormMode,
  userId: string,
  signal: AbortSignal
) => ({
  signal,
  method: "POST",
  body: buildFormPayload({ values, oldValues: initialState, mode, csrfToken: userId }),
});
export { shouldShowTab, type TabWithParentInfo } from "./tabUtils";
