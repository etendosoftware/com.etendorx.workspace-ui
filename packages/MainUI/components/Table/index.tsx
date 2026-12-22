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
  MaterialReactTable,
  MRT_ToggleFullScreenButton,
  type MRT_Row,
  type MRT_RowVirtualizer,
  useMaterialReactTable,
  type MRT_TableBodyRowProps,
  type MRT_TableInstance,
  type MRT_VisibilityState,
  type MRT_Cell,
  type MRT_Column,
} from "material-react-table";
import type { ColumnFiltersState, SortingState, ExpandedState, Updater } from "@tanstack/react-table";
import { useStyle } from "./styles";
import "./styles/rowDragOver.css";
import type {
  EntityData,
  GridProps,
  Column,
  Field,
  FormInitializationResponse,
  RefListField,
  Tab,
  UIPattern,
} from "@workspaceui/api-client/src/api/types";
import { FieldType, UIPattern as UIPatternEnum } from "@workspaceui/api-client/src/api/types";
import { isRecordCreationBlocked, isRecordEditionBlocked } from "./utils/uiPatternPermissions";
import type { TranslateFunction } from "@/hooks/types";
import React, { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ColumnVisibilityMenu from "../Toolbar/Menus/ColumnVisibilityMenu";
import { useDatasourceContext } from "@/contexts/datasourceContext";
import EmptyState from "./EmptyState";
import { useToolbarCommands } from "@/contexts/ToolbarContext";
import { TOOLBAR_ACTION_OWNERS } from "@/utils/toolbar/actionOwnership";
import useTableSelection from "@/hooks/useTableSelection";
import { useKeyboardShortcuts, type ShortcutMap } from "@/hooks/useKeyboardShortcuts";
import { useIsCurrentWindowActive } from "@/hooks/useShortcutBindings";
import { useFocusContext } from "@/contexts/focus";
import { useGridShortcuts } from "./hooks/useGridShortcuts";
import { useRowKeyboardNavigation } from "./hooks/useRowKeyboardNavigation";
import { TableErrorDisplay } from "./TableErrorDisplay";
import { useTableLocalization } from "@/hooks/table/useTableLocalization";
import { useTranslation } from "@/hooks/useTranslation";
import { useTabContext } from "@/contexts/tab";
import { useTopBarSlots } from "@/contexts/TitleActionsSlot";
import { useToolbarExtrasSlot } from "@/contexts/ToolbarExtrasSlot";
import { createPortal } from "react-dom";
import { getTabCountKey } from "@/stores/tabCountsStore";
import { useTabRecordCount } from "@/hooks/table/useTabRecordCount";
import { useSelectedRecords } from "@/hooks/useSelectedRecords";
import { useTabRefreshContext } from "@/contexts/TabRefreshContext";
import { REFRESH_TYPES } from "@/utils/toolbar/constants";
import { useSelected } from "@/hooks/useSelected";
import { useWindowStore } from "@/stores/windowStore";
import { useGridCsvExport } from "@/hooks/table/useGridCsvExport";
import { useCurrentWindowIdentifier, useCurrentWindowId } from "@/contexts/CurrentWindowContext";
import { FORM_MODES, NEW_RECORD_ID } from "@/utils/url/constants";
import { logger } from "@/utils/logger";
import PlusFolderFilledIcon from "../../../ComponentLibrary/src/assets/icons/folder-plus-filled.svg";
import MinusFolderIcon from "../../../ComponentLibrary/src/assets/icons/folder-minus.svg";
import CircleFilledIcon from "../../../ComponentLibrary/src/assets/icons/circle-filled.svg";
import ChevronUp from "../../../ComponentLibrary/src/assets/icons/chevron-up.svg";
import ChevronDown from "../../../ComponentLibrary/src/assets/icons/chevron-down.svg";
import CheckIcon from "../../../ComponentLibrary/src/assets/icons/check.svg";
import { AddAttachmentModal } from "../Form/FormView/Sections/AddAttachmentModal";
import { createAttachment } from "@workspaceui/api-client/src/api/attachments";
import { datasource } from "@workspaceui/api-client/src/api/datasource";
import { useTableData } from "@/hooks/table/useTableData";
import { useFrozenWhileHidden } from "@/hooks/table/useFrozenWhileHidden";
import { useFillGridViewport } from "@/hooks/table/useFillGridViewport";
import { useIsActiveTab } from "@/contexts/ActiveTabContext";
import { isEmptyArray, isEmptyObject } from "@/utils/commons";
import { isSameColumnVisibility, resolveUpdater } from "@/utils/table/columnState";
import { useUserStore } from "@/stores/userStore";
import { useUserContext } from "@/hooks/useUserContext";
import { logoutOnSessionSaveError } from "@/hooks/useFormAction";
import {
  getDisplayColumnDefOptions,
  getMUITableBodyCellProps,
  getCurrentRowCanExpand,
  getCellTitle,
} from "@/utils/table/utils";
import { openRecordInForm } from "@/utils/table/openRecordInForm";
import { scrollRowIntoContainer } from "@/utils/table/scrollRowIntoContainer";
import { getCalloutChangedFieldNames, processCalloutColumnValues } from "./utils/calloutUtils";
import { getRowToSaveOnRowClick, shouldSaveOnRowBlur } from "./utils/rowLeave";
import { createRowSaveTracker } from "./utils/rowSaveTracker";
import {
  ACTION_FORM_INITIALIZATION,
  MODE_CHANGE,
  FIC_ERROR_STATUS,
} from "@/utils/hooks/useFormInitialization/constants";
import { showCalloutMessages } from "@/utils/callouts/calloutMessages";
import { getGridHighlightScope } from "@/utils/callouts/calloutHighlight";
import { useCalloutHighlightStore } from "@/stores/calloutHighlightStore";
import { CalloutHighlightOverlay } from "@/components/CalloutHighlightOverlay";
import { COLUMN_NAMES } from "./constants";
import { TreeColumnFilter } from "./TreeColumnFilter";
import { buildGridCharacteristicsContext, toAppliedFilterOptions } from "@/utils/table/characteristicsFilter";
import type { FilterOption } from "@workspaceui/api-client/src/utils/column-filter-utils";
import { FIELD_REFERENCE_CODES, isImmediateCalloutReference } from "@/utils/form/constants";
import { useTableStatePersistenceTab } from "@/hooks/useTableStatePersistenceTab";
import { CellContextMenu } from "./CellContextMenu";
import { HeaderContextMenu, type SummaryType } from "./HeaderContextMenu";
import { RecordCounterBar } from "@workspaceui/componentlibrary/src/components";
import { formatRecordCount } from "@workspaceui/componentlibrary/src/components/Table/RecordCounters/formatRecordCount";
import type {
  EditingRowsState,
  InlineEditingContextMenu,
  RowValidationResult,
  EditingRowStateUtils,
  EditingRowData,
  SaveResult,
  ValidationError,
} from "./types/inlineEditing";
import { createEditingRowStateUtils, getMergedRowData, hasRowsWithUnsavedChanges } from "./utils/editingRowUtils";
import { ActionsColumn } from "./ActionsColumn";
import { SummaryRow } from "./SummaryRow";
import { validateFieldRealTime } from "./utils/validationUtils";
import { getFieldReference, buildPayloadByInputName } from "@/utils";
import { deriveStandardInputName } from "@/utils/form/extensionFieldUtils";
import { copyColumnLength } from "@/utils/form/columnLength";
import { applyOutFields, buildGridVisibleProperties } from "@/utils/callouts/calloutPayload";
import { useTableConfirmation } from "./hooks/useTableConfirmation";
import { useColumnLayout } from "./hooks/useColumnLayout";
import { useTableGrouping } from "./hooks/useTableGrouping";
import { type ColumnActionsMenuArgs, buildColumnActionsMenuItems } from "./ColumnActionsMenuItems";
import { getGroupRowProps, getGroupingColumnProps } from "./utils/groupingColumns";
import { isGroupRow } from "@/utils/table/grouping";
import { useInlineTableDirOptions } from "./hooks/useInlineTableDirOptions";
import { useInlineEditInitialization } from "./hooks/useInlineEditInitialization";
import {
  canSortWithEditingRows,
  canFilterWithEditingRows,
  mergeOptimisticRecordsWithSort,
  canUseVirtualScrollingWithEditing,
} from "./utils/tableFeatureCompatibility";
import { createKeyboardNavigationManager, type KeyboardNavigationManager } from "./utils/keyboardNavigation";
import {
  useDebouncedCallback,
  useStableCallback,
  usePerformanceMonitor,
  useMemoryManager,
} from "./utils/performanceOptimizations";
import { useScreenReaderAnnouncer, generateAriaAttributes } from "./utils/accessibilityUtils";
import { GRID_FOCUS_TARGET_ATTRIBUTE } from "@/utils/window/splitView";
import { DIRTY_SOURCE_KINDS, buildDirtySourceKey } from "@/utils/window/dirtyState";
import { useStatusModal } from "@/hooks/Toolbar/useStatusModal";
import StatusModal from "@workspaceui/componentlibrary/src/components/StatusModal";
import { globalCalloutManager } from "@/services/callouts";
import { getFieldsByColumnName } from "@workspaceui/api-client/src/utils/metadata";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import "./styles/inlineEditing.css";
import { isFieldReadOnly, isHiddenByDisplayLogic, type ParentRecordContext } from "./utils/fieldAccess";
import { useRowDropZone } from "@/hooks/table/useRowDropZone";
import { useTreeNodeDragDrop, TREE_DRAG_TYPE } from "@/hooks/table/useTreeNodeDragDrop";
import { formatTimeTo12Hour, getTimeFormatters } from "@/utils/date/utils";
import { getSingleRecordAutoSelectDecision } from "./utils/singleRecordAutoSelect";
import { isGridBottomReached } from "./utils/viewportFill";
import GridFilterMessage from "./GridFilterMessage";
import { getSrAutoOpenDecision } from "./utils/srAutoOpen";
import { notifyStaleObjectAwareError } from "./utils/saveOperations";
import { buildTabExtraProperties } from "@/utils/table/extraProperties";

/** How long a cancelled row stays marked, to ignore the blur events its removal causes. */
const CANCELLED_ROW_GRACE_MS = 1000;

// Lazy load CellEditorFactory once at module level to avoid recreating on every render
const CellEditorFactory = React.lazy(() => import("./CellEditors/CellEditorFactory"));

type RowProps = (props: {
  isDetailPanel?: boolean;
  row: MRT_Row<EntityData>;
  table: MRT_TableInstance<EntityData>;
}) => Omit<MRT_TableBodyRowProps<EntityData>, "staticRowIndex">;

/**
 * Get field identifier from row values
 * Handles both inputName and hqlName based keys
 */
const getFieldIdentifier = (
  rowValues: Record<string, unknown>,
  fieldInputName: string,
  fieldHqlName: string
): unknown => {
  // hqlName first: initialization, selections and callouts all store it there; an inputName key
  // can only be a leftover and showed the label from before a callout changed the value.
  const identifierKeyFromInput = `${fieldInputName}$_identifier`;
  const identifierKeyFromHql = `${fieldHqlName}$_identifier`;
  return rowValues[identifierKeyFromHql] || rowValues[identifierKeyFromInput];
};

/**
 * Get field entries from row values
 * Handles both inputName and hqlName based keys
 */
const getFieldEntries = (rowValues: Record<string, unknown>, fieldInputName: string, fieldHqlName: string): unknown => {
  const entriesKeyFromInput = `${fieldInputName}$_entries`;
  const entriesKeyFromHql = `${fieldHqlName}$_entries`;
  return rowValues[entriesKeyFromHql] || rowValues[entriesKeyFromInput];
};

/**
 * Create field with augmented data (identifier and entries)
 */
const createFieldWithData = (
  field: Field,
  fieldInputName: string,
  fieldIdentifier: unknown,
  fieldEntries: unknown
): Field => {
  const identifierKeyFromInput = `${fieldInputName}$_identifier`;
  const entriesKeyFromInput = `${fieldInputName}$_entries`;

  return {
    ...field,
    ...(fieldIdentifier ? { [identifierKeyFromInput]: fieldIdentifier } : {}),
    ...(fieldEntries ? { [entriesKeyFromInput]: fieldEntries } : {}),
  };
};

/**
 * Shared props for cell editing context
 * Contains common editing-related dependencies used across cell components
 */
interface CellEditingContextProps {
  initialFocusCell: { rowId: string; columnName: string } | null;
  session: Record<string, unknown> | undefined;
  /** AD window id, so inline-edit readonly logic resolves window-scoped preferences. */
  windowId?: string;
  /** Tab id, to show the highlight of the cells a callout changed in this tab's rows. */
  tabId: string;
  /** Fields of the tab, to evaluate display and read-only logic like the form view does. */
  tabFields?: Record<string, Field>;
  /** Record and fields of the parent tab, which the expressions of this tab can read as in the form view. */
  parentContext?: ParentRecordContext;
  editingRowUtils: EditingRowStateUtils;
  keyboardNavigationManager: KeyboardNavigationManager | null;
  handleCellValueChange: (
    rowId: string,
    fieldKey: string,
    value: unknown,
    optionData?: Record<string, unknown>,
    field?: Field
  ) => void;
  validateFieldOnBlur: (rowId: string, fieldKey: string) => void;
  setInitialFocusCell: (cell: { rowId: string; columnName: string } | null) => void;
  loadTableDirOptions: (
    field: Field,
    searchQuery?: string,
    rowValues?: Record<string, unknown>
  ) => Promise<RefListField[]>;
  isLoadingTableDirOptions: (fieldName: string) => boolean;
}

/**
 * Props for EditableCellContent component
 * Extends CellEditingContextProps with cell-specific props
 */
interface EditableCellContentProps extends CellEditingContextProps {
  rowId: string;
  fieldKey: string;
  columnName: string;
  editingData: EditingRowData;
  fieldMapping: { fieldType: FieldType; field: Field };
}

/**
 * Editable cell content component
 * Extracted from inline Cell definition to reduce cognitive complexity
 */
/** The session prop of cells while no row is being edited (only editable cells read it). */
const NO_EDITING_SESSION: Record<string, unknown> = {};

const EditableCellContent: React.FC<EditableCellContentProps> = ({
  rowId,
  fieldKey,
  columnName,
  editingData,
  fieldMapping,
  initialFocusCell,
  session,
  editingRowUtils,
  keyboardNavigationManager,
  handleCellValueChange,
  validateFieldOnBlur,
  setInitialFocusCell,
  loadTableDirOptions,
  isLoadingTableDirOptions,
  windowId,
  tabId,
  tabFields,
  parentContext,
}) => {
  const { t } = useTranslation();
  const currentValue =
    fieldKey in editingData.modifiedData ? editingData.modifiedData[fieldKey] : editingData.originalData[fieldKey];

  const shouldAutoFocus = initialFocusCell?.rowId === rowId && initialFocusCell?.columnName === columnName;
  const isNewRow = editingData.isNew || false;
  const rowValues = { ...editingData.originalData, ...editingData.modifiedData };
  const shouldBeReadOnly = isFieldReadOnly(
    fieldMapping.field,
    isNewRow,
    rowValues,
    session,
    windowId,
    tabFields,
    parentContext
  );

  const fieldInputName = fieldMapping.field.inputName || fieldMapping.field.hqlName || fieldKey;
  const fieldHqlName = fieldMapping.field.hqlName || fieldMapping.field.columnName || fieldKey;

  const fieldIdentifier = getFieldIdentifier(rowValues, fieldInputName, fieldHqlName);
  const fieldEntries = getFieldEntries(rowValues, fieldInputName, fieldHqlName);

  const fieldWithData = createFieldWithData(fieldMapping.field, fieldInputName, fieldIdentifier, fieldEntries);

  return (
    <div className="inline-edit-cell-container">
      <React.Suspense
        fallback={
          <div className="inline-edit-loading">
            <span className="text-gray-500 text-sm">{t("common.loading")}</span>
          </div>
        }>
        <CellEditorFactory
          fieldType={fieldMapping.fieldType}
          value={currentValue}
          onChange={(value, optionData) =>
            handleCellValueChange(rowId, fieldKey, value, optionData, fieldMapping.field)
          }
          onBlur={() => {
            validateFieldOnBlur(rowId, fieldKey);
            if (shouldAutoFocus) {
              setInitialFocusCell(null);
            }
          }}
          field={fieldWithData}
          hasError={Boolean(editingData.validationErrors[fieldMapping.field.name || columnName])}
          disabled={editingData.isSaving || shouldBeReadOnly}
          rowId={rowId}
          columnId={fieldKey}
          keyboardNavigationManager={keyboardNavigationManager}
          shouldAutoFocus={shouldAutoFocus}
          loadOptions={async (_field, searchQuery) => {
            const freshEditingData = editingRowUtils.getEditingRowData(rowId);
            const freshRowValues = freshEditingData
              ? { ...freshEditingData.originalData, ...freshEditingData.modifiedData }
              : rowValues;
            return await loadTableDirOptions(fieldMapping.field, searchQuery, freshRowValues);
          }}
          isLoadingOptions={(fieldName) => isLoadingTableDirOptions(fieldName)}
          data-testid="CellEditorFactory__8ca888"
        />
      </React.Suspense>
      <CalloutHighlightOverlay
        scope={getGridHighlightScope(tabId, rowId)}
        fieldName={fieldKey}
        data-testid="CalloutHighlightOverlay__8ca888"
      />
    </div>
  );
};

/**
 * Props for ActionsColumnCell component
 */
interface ActionsColumnCellProps {
  row: MRT_Row<EntityData>;
  editingRowUtils: EditingRowStateUtils;
  handleEditRow: (row: MRT_Row<EntityData>) => void;
  handleSaveRow: (rowId: string) => void;
  handleCancelRow: (rowId: string) => void;
  /** Selects this row and opens its record in form view. */
  onOpenForm: () => void;
  uIPattern?: UIPattern;
}

/**
 * Actions column cell component
 * Extracted from inline Cell definition
 */
const ActionsColumnCell: React.FC<ActionsColumnCellProps> = ({
  row,
  editingRowUtils,
  handleEditRow,
  handleSaveRow,
  handleCancelRow,
  onOpenForm,
  uIPattern,
}) => {
  const rowId = String(row.original.id);
  const editingData = editingRowUtils.getEditingRowData(rowId);
  const isEditing = editingRowUtils.isRowEditing(rowId);
  const isSaving = editingData?.isSaving || false;
  const hasErrors = editingData ? Object.values(editingData.validationErrors).some((error) => error) : false;

  return (
    <ActionsColumn
      row={row}
      isEditing={isEditing}
      isSaving={isSaving}
      hasErrors={hasErrors}
      validationErrors={editingData?.validationErrors}
      onEdit={() => handleEditRow(row)}
      onSave={() => handleSaveRow(rowId)}
      onCancel={() => handleCancelRow(rowId)}
      onOpenForm={onOpenForm}
      data-testid="ActionsColumn__8ca888"
      uIPattern={uIPattern}
    />
  );
};

/**
 * Props for DataColumnCell component
 * Handles both editing and display modes for data columns
 * Extends CellEditingContextProps with column-specific props
 */
interface DataColumnCellProps extends CellEditingContextProps {
  renderedCellValue: React.ReactNode;
  row: MRT_Row<EntityData>;
  table: MRT_TableInstance<EntityData>;
  col: Column;
  originalCell?: (props: {
    renderedCellValue: React.ReactNode;
    row: MRT_Row<EntityData>;
    table: MRT_TableInstance<EntityData>;
  }) => React.ReactNode;
  columnFieldMappings: Map<string, { fieldType: FieldType; field: Field }>;
}

/**
 * Data column cell component
 * Extracted from inline Cell definition to prevent component remounts
 * Handles both editing mode (with EditableCellContent) and display mode
 */
const DataColumnCell: React.FC<DataColumnCellProps> = ({
  renderedCellValue,
  row,
  table,
  col,
  originalCell,
  editingRowUtils,
  columnFieldMappings,
  initialFocusCell,
  session,
  keyboardNavigationManager,
  handleCellValueChange,
  validateFieldOnBlur,
  setInitialFocusCell,
  loadTableDirOptions,
  isLoadingTableDirOptions,
  windowId,
  tabId,
  tabFields,
  parentContext,
}) => {
  const rowId = String(row.original.id);
  const isEditing = editingRowUtils.isRowEditing(rowId);
  const fieldKey = col.columnName || col.name;

  // If this row is being edited, render the appropriate cell editor
  if (isEditing && col.name !== COLUMN_NAMES.ACTIONS) {
    const editingData = editingRowUtils.getEditingRowData(rowId);
    if (!editingData) return <>{renderedCellValue}</>;

    const fieldMapping = columnFieldMappings.get(col.name);
    if (!fieldMapping) return <>{renderedCellValue}</>;

    return (
      <EditableCellContent
        rowId={rowId}
        fieldKey={fieldKey}
        columnName={col.name}
        editingData={editingData}
        fieldMapping={fieldMapping}
        initialFocusCell={initialFocusCell}
        session={session}
        editingRowUtils={editingRowUtils}
        keyboardNavigationManager={keyboardNavigationManager}
        handleCellValueChange={handleCellValueChange}
        validateFieldOnBlur={validateFieldOnBlur}
        setInitialFocusCell={setInitialFocusCell}
        loadTableDirOptions={loadTableDirOptions}
        isLoadingTableDirOptions={isLoadingTableDirOptions}
        windowId={windowId}
        tabId={tabId}
        tabFields={tabFields}
        parentContext={parentContext}
        data-testid="EditableCellContent__8ca888"
      />
    );
  }

  // Format Time values for read-only display in the grid: regular Time is converted
  // from UTC to local, Absolute Time is shown as-is (no timezone shift), and both are
  // rendered in 12-hour "AM/PM" format to match the form inputs.
  const fieldMapping = columnFieldMappings.get(col.name);
  const field = fieldMapping?.field;

  const isLinkDisabled = field?.isReferencedWindowAccessible === false;

  // For non-editing cells, check if we should show identifier instead of UUID
  const identifierKey = `${fieldKey}$_identifier`;
  const identifier = row.original[identifierKey];
  if (fieldMapping?.fieldType === FieldType.TIME && typeof renderedCellValue === "string" && renderedCellValue) {
    const absolute = field?.column?.reference === FIELD_REFERENCE_CODES.ABSOLUTE_TIME.id;
    const { toDisplay } = getTimeFormatters(absolute);
    const displayValue = formatTimeTo12Hour(toDisplay(renderedCellValue));
    return <div className="table-cell-content">{displayValue}</div>;
  }

  if (identifier && typeof identifier === "string" && typeof renderedCellValue === "string") {
    if (!isLinkDisabled && originalCell && typeof originalCell === "function") {
      return <>{originalCell({ renderedCellValue: identifier, row, table })}</>;
    }
    return <div className="table-cell-content">{identifier}</div>;
  }

  // Preserve original rendering logic and formatting
  if (!isLinkDisabled && originalCell && typeof originalCell === "function") {
    return <>{originalCell({ renderedCellValue, row, table })}</>;
  }

  return <div className="table-cell-content">{renderedCellValue}</div>;
};

const getRowId = (row: EntityData) => String(row.id);

// Helper function to convert Column to FieldType using existing utilities
// Simple cache implementation with size limit
const fieldTypeCache = new Map<string, FieldType>();
const MAX_CACHE_SIZE = 100;

// Type for product option data from datasource
interface ProductOptionData {
  cCurrencyId?: string;
  currency?: string;
  currency$id?: string;
  product$currency$id?: string;
  cUomId?: string;
  uOM?: string;
  uOM$id?: string;
  product$uOM$id?: string;
  standardPrice?: number;
  netListPrice?: number;
  listPrice?: number;
  priceLimit?: number;
  limitPrice?: number;
}

/**
 * Row values sent to a callout: fields of the tab (by hqlName, inputName or columnName) and their
 * identifier, entries and _data companions. Grid-only keys such as column labels are left out.
 */
const filterCalloutRowData = (rowData: Record<string, unknown>, fields: Record<string, Field>) => {
  const validFieldNames = new Set([
    ...Object.keys(fields),
    ...Object.values(fields).map((f) => f.inputName),
    ...Object.values(fields).map((f) => f.columnName),
  ]);
  const isCompanionKey = (key: string) =>
    key.endsWith("$_identifier") || key.endsWith("$_entries") || key.endsWith("_data");

  return Object.fromEntries(
    Object.entries(rowData).filter(([key]) => {
      const baseFieldName = key.replace(/(\$_identifier|\$_entries|_data)$/, "");
      return validFieldNames.has(key) || validFieldNames.has(baseFieldName) || isCompanionKey(key);
    })
  );
};

/**
 * Legacy fallback for product selectors without out-field metadata: the order, price list, currency,
 * UOM and prices the product callout needs. It only fills the inputs the out-fields did not set.
 */
const addLegacyProductCalloutInputs = (
  calloutData: Record<string, unknown>,
  optionData: Record<string, unknown>,
  parentRecord: EntityData | null | undefined,
  session: Record<string, unknown>
): void => {
  const outFieldInputs = { ...calloutData };
  const productOption = optionData as ProductOptionData;
  const parentData = parentRecord;

  // CRITICAL: Add parent order ID to payload
  // The product callout needs this to query order data (date, isCashVAT, etc.) for tax calculation
  if (parentData?.id) {
    calloutData.inpcOrderId = String(parentData.id);
  }

  // Get priceList from parentRecord (order header)
  const priceListFromParent = parentData?.priceList || parentData?.mPricelistId;
  if (priceListFromParent) {
    calloutData.inpmPricelistId = priceListFromParent;
  }

  // Try multiple possible field names for currency (from datasource response)
  calloutData.inpmProductId_CURR =
    productOption.cCurrencyId ||
    productOption.currency ||
    productOption.currency$id ||
    productOption.product$currency$id ||
    parentData?.currency ||
    parentData?.cCurrencyId ||
    session.$C_Currency_ID;

  // Try multiple possible field names for UOM (from datasource response)
  calloutData.inpmProductId_UOM =
    productOption.cUomId ||
    productOption.uOM ||
    productOption.uOM$id ||
    productOption.product$uOM$id ||
    session["#C_UOM_ID"] ||
    "";

  // Try multiple possible field names for prices (from datasource response)
  calloutData.inpmProductId_PSTD = String(
    productOption.standardPrice || productOption.netListPrice || productOption.listPrice || 0
  );
  calloutData.inpmProductId_PLIST = String(productOption.netListPrice || productOption.listPrice || 0);
  calloutData.inpmProductId_PLIM = String(productOption.priceLimit || productOption.limitPrice || 0);

  // Add complete product_data object for backend callout (needed for tax calculation)
  calloutData.product_data = optionData;

  // Set default quantity if not present in current row data
  if (!calloutData.inpqtyordered) {
    calloutData.inpqtyordered = "1";
  }

  for (const [key, value] of Object.entries(outFieldInputs)) {
    if (key.startsWith("inpmProductId_") && value !== "") calloutData[key] = value;
  }
};

/**
 * Popups an editing row opens (dropdown menus, confirmation dialogs); they render in a portal. The
 * modal root (role "presentation") is included because the focus of a confirmation dialog lands on
 * its content box, which is not inside a role "dialog": cancelling an edit would save the row instead.
 */
const ROW_POPUP_SELECTOR = '[role="menu"], [role="listbox"], [role="dialog"], [role="presentation"]';

// Extended Column type with optional metadata properties
interface ExtendedColumn extends Column {
  column?: {
    reference?: string;
    referencedEntity?: string;
    readOnlyLogicExpression?: string;
  };
  readOnlyLogicExpression?: string;
  isReadOnly?: boolean;
  isUpdatable?: boolean;
  isReferencedWindowAccessible?: boolean;
  isAuditField?: boolean;
}

const getFieldTypeFromColumn = (column: Column): FieldType => {
  // Create a cache key based on column properties that affect field type
  const cacheKey = `${column.name}-${column.type}-${column.column?.reference}-${column.displayType}`;

  const cached = fieldTypeCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  let fieldType: FieldType;

  // First, check if this is a TABLEDIR field based on referencedEntity
  // Fields with referencedEntity should be TABLEDIR, not SELECT
  const extColumn = column as ExtendedColumn;
  if (column.referencedEntity || extColumn.column?.referencedEntity) {
    fieldType = FieldType.TABLEDIR;
  } else if (column.type && Object.values(FieldType).includes(column.type as FieldType)) {
    fieldType = column.type as FieldType;
  } else {
    // Fallback to reference mapping if type is not set or invalid
    fieldType = getFieldReference(column.column?.reference);
  }

  // Note: Special case corrections are now handled in parseColumns

  // Field type detection completed - special cases handled in parseColumns

  // Limit cache size to prevent memory leaks
  if (fieldTypeCache.size >= MAX_CACHE_SIZE) {
    const firstKey = fieldTypeCache.keys().next().value;
    if (firstKey) {
      fieldTypeCache.delete(firstKey);
    }
  }

  fieldTypeCache.set(cacheKey, fieldType);
  return fieldType;
};

// Helper function to convert Column to Field for cell editors
// Simple cache implementation with size limit
const fieldCache = new Map<string, Field>();

const columnToFieldForEditor = (column: Column): Field => {
  // Extract readOnlyLogicExpression from column (now populated by parseColumns)
  const extColumn = column as ExtendedColumn;
  const readOnlyLogicExpression = extColumn.readOnlyLogicExpression || extColumn.column?.readOnlyLogicExpression;

  // Extract isReadOnly and isUpdatable from column
  const isReadOnly = extColumn.isReadOnly || false;
  const isUpdatable = extColumn.isUpdatable !== false; // Default to true if not specified

  // Create a cache key based on column properties that affect the Field conversion
  // Include a version marker to invalidate old cache entries when logic changes
  const cacheKey = `v3-${column.name}-${column.fieldId}-${column.isMandatory}-${column.type}-${!!readOnlyLogicExpression}`;

  const cachedField = fieldCache.get(cacheKey);
  if (cachedField) {
    return cachedField;
  }

  // Use the refList and referencedEntity from the column (set by parseColumns)
  const refList = Array.isArray(column.refList) ? column.refList : [];

  // Get the corrected field type using the same logic as getFieldTypeFromColumn
  const correctedFieldType = getFieldTypeFromColumn(column);

  // Create a minimal Field object with the data we need for cell editors
  const field: Field = {
    name: column.name,
    hqlName: column.name,
    inputName: column.name,
    columnName: column.columnName || column.name,
    process: "",
    shownInStatusBar: Boolean(column.shownInStatusBar),
    tab: "",
    displayed: column.displayed !== false,
    startnewline: false,
    showInGridView: column.showInGridView !== false,
    fieldGroup$_identifier: "",
    fieldGroup: "",
    isMandatory: column.isMandatory || false,
    startinoddcolumn: false,
    displayOnSameLine: false,
    obuiappColspan: null,
    obuiappRowspan: null,
    column: column.column || {},
    id: column.fieldId || column.id,
    module: "",
    hasDefaultValue: false,
    refColumnName: column.column?.reference || "",
    targetEntity: String(column.referencedEntity || column.datasourceId || ""),
    gridProps: {} as GridProps,
    type: String(correctedFieldType),
    field: [],
    selector: column.selector,
    refList: refList,
    referencedEntity: String(column.referencedEntity || ""),
    referencedWindowId: column.referencedWindowId || "",
    referencedTabId: "",
    displayLogicExpression: undefined,
    readOnlyLogicExpression: readOnlyLogicExpression,
    isReadOnly: isReadOnly,
    isDisplayed: column.displayed !== false,
    sequenceNumber: Number(column.sequenceNumber || 0),
    isUpdatable: isUpdatable,
    description: column.header,
    helpComment: "",
    processDefinition: undefined,
    processAction: undefined,
    etmetaCustomjs: column.customJs || null,
    isActive: true,
    gridDisplayLogic: "",
    isReferencedWindowAccessible: extColumn.isReferencedWindowAccessible,
  } as Field;

  // Limit cache size to prevent memory leaks
  if (fieldCache.size >= MAX_CACHE_SIZE) {
    const firstKey = fieldCache.keys().next().value;
    if (firstKey) {
      fieldCache.delete(firstKey);
    }
  }

  fieldCache.set(cacheKey, field);
  return field;
};

interface GridTopToolbarParams {
  mrtTable: MRT_TableInstance<EntityData>;
  displayRecords: EntityData[];
  hasMoreRecords: boolean;
  t: TranslateFunction;
  baseColumns: Column[];
  tab: Tab;
  footerSlot: HTMLElement | null;
  titleSuffixSlot: HTMLElement | null;
  toolbarExtrasSlot: HTMLElement | null;
  isGridVisible: boolean;
  loading: boolean;
  tableColumnFilters: ColumnFiltersState;
  handleDateTextFilterChange: (columnId: string, value: string) => void;
}

/**
 * Top toolbar of the grid: the record counter and quick filters, or only the exit control while the grid is full
 * screen. The counter and the view controls move to the footer and the tab toolbar when those slots are there.
 * Kept out of the component so that its branches do not count towards the component's complexity.
 */
const renderGridTopToolbar = ({
  mrtTable,
  displayRecords,
  hasMoreRecords,
  t,
  baseColumns,
  tab,
  footerSlot,
  titleSuffixSlot,
  toolbarExtrasSlot,
  isGridVisible,
  loading,
  tableColumnFilters,
  handleDateTextFilterChange,
}: GridTopToolbarParams) => {
  const isFullScreen = mrtTable.getState().isFullScreen;

  if (isFullScreen) {
    return (
      <div className="flex justify-end items-center px-2 py-1 bg-white border-b border-gray-100">
        <MRT_ToggleFullScreenButton table={mrtTable} data-testid="MRT_ToggleFullScreenButton__8ca888" />
        <button
          type="button"
          onClick={() => mrtTable.setIsFullScreen(false)}
          className="ml-1 p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-900 text-lg leading-none"
          aria-label={t("table.tooltips.exitFullscreen")}>
          ✕
        </button>
      </div>
    );
  }

  const rowSelection = mrtTable.getState().rowSelection;
  const selCount = Object.keys(rowSelection).filter((id) => rowSelection[id]).length;
  const loaded = displayRecords.length;
  const labels = {
    showingRecords: t("table.counter.showingRecords"),
    showingPartialRecords: t("table.counter.showingPartialRecords"),
    selectedRecords: t("table.counter.selectedRecords"),
    recordsLoaded: t("table.counter.recordsLoaded"),
  };
  // isSelectionColumn maps to AD_COLUMN.ISSELECTIONCOLUMN=Y, which marks columns
  // that Etendo Classic shows in the quick-filter bar above the grid.
  const quickFilterCols = baseColumns.filter((col: Column) => col.isSelectionColumn);
  // The root tab hands its counter to the footer and its view controls to the toolbar, which frees this row.
  const canDockInChrome = tab.tabLevel === 0 && footerSlot && titleSuffixSlot && toolbarExtrasSlot;
  // Child tabs: the count goes to the tab badge; the selection and view controls to the tab's own toolbar.
  const canDockChild = tab.tabLevel > 0 && toolbarExtrasSlot;
  const counterBar = (
    <RecordCounterBar
      totalRecords={loaded}
      loadedRecords={loaded}
      hasMoreRecords={hasMoreRecords}
      selectedCount={selCount}
      isLoading={loading}
      labels={labels}
      variant={canDockInChrome ? "inline" : "bar"}
      showTotal={!canDockInChrome}
      actions={
        canDockInChrome ? undefined : (
          <>
            <MRT_ToggleFullScreenButton table={mrtTable} data-testid="MRT_ToggleFullScreenButton__8ca888" />
          </>
        )
      }
      data-testid="RecordCounterBar__8ca888"
    />
  );
  // The full screen control goes to the toolbar slot, while the grid is the pane on screen.
  const dockFullScreen = (slot: Element) =>
    isGridVisible
      ? createPortal(
          <MRT_ToggleFullScreenButton table={mrtTable} data-testid="MRT_ToggleFullScreenButton__8ca888" />,
          slot
        )
      : null;
  if (canDockChild) return dockFullScreen(toolbarExtrasSlot);

  return (
    <>
      {canDockInChrome ? dockFullScreen(toolbarExtrasSlot) : counterBar}
      {quickFilterCols.length > 0 && (
        <div className="flex flex-wrap gap-2 px-2 py-1 border-b border-transparent-neutral-10 bg-white">
          {quickFilterCols.map((col: Column) => {
            const currentFilter = tableColumnFilters.find((f) => f.id === col.id || f.id === col.columnName);
            const currentValue = currentFilter && typeof currentFilter.value === "string" ? currentFilter.value : "";
            return (
              <div key={col.id} className="flex items-center gap-1 min-w-[160px] max-w-[240px]">
                <span className="text-xs text-transparent-neutral-60 whitespace-nowrap shrink-0">{col.header}:</span>
                <input
                  type="text"
                  value={currentValue}
                  onChange={(e) => handleDateTextFilterChange(col.id, e.target.value)}
                  placeholder="…"
                  className="flex-1 text-sm border border-transparent-neutral-20 rounded px-1 py-0.5 outline-none focus:border-dynamic-main bg-transparent"
                />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

interface TitleRecordCountProps {
  slot: HTMLElement | null;
  isGridVisible: boolean;
  isLoading: boolean;
  count: number;
  /** More records than the loaded ones exist: the count shows "N+" instead of passing for the total. */
  hasMoreRecords: boolean;
  t: TranslateFunction;
}

/** Record count of the active grid, shown in the shared title bar through a portal. */
const TitleRecordCount = ({ slot, isGridVisible, isLoading, count, hasMoreRecords, t }: TitleRecordCountProps) => {
  if (!slot || !isGridVisible) return null;
  const label = isLoading
    ? ""
    : t("table.counter.titleCount").replace("{count}", formatRecordCount(count, hasMoreRecords));
  return createPortal(
    <span className="flex items-center gap-2" data-testid="TitleRecordCount__table">
      <span className="whitespace-nowrap text-xs text-(--ui-text-soft)">{label}</span>
    </span>,
    slot
  );
};

/** Confirmation dialog of the grid (discard changes, save with errors). */
const ConfirmationDialog = ({ state }: { state: ReturnType<typeof useTableConfirmation>["confirmationState"] }) => {
  const isError = state.statusType === "error";
  return (
    <StatusModal
      open={state.isOpen}
      statusType={state.statusType}
      statusText={isError ? state.title : `${state.title}\n\n${state.message}`}
      errorMessage={isError ? state.message : undefined}
      saveLabel={state.confirmText || "OK"}
      secondaryButtonLabel={state.showCancel ? state.cancelText : undefined}
      onSave={state.onConfirm}
      onCancel={state.onCancel}
      onClose={state.onCancel}
      isDeleteSuccess={false}
      data-testid="ConfirmationDialog__8ca888"
    />
  );
};

interface DynamicTableProps {
  setRecordId: React.Dispatch<React.SetStateAction<string>>;
  onRecordSelection?: (recordId: string) => void;
  isTreeMode?: boolean;
  isVisible?: boolean;
  /**
   * True when the grid is the only pane on screen. It is visible but NOT
   * primary in split view, where the form pane owns the user's attention.
   */
  isPrimaryView?: boolean;
  /**
   * True when the whole tab is collapsed, i.e. its level is not expanded and `Tab` renders it
   * inside a `hidden` container. Distinct from `isVisible`, which only tells grid pane from form
   * pane *within* this tab and therefore stays true for a tab the user cannot see at all.
   */
  isTabCollapsed?: boolean;
  areFiltersDisabled?: boolean;
  uIPattern?: UIPattern;
  isFocused?: boolean;
  /** Focus region of this grid's tab; when set, the grid tracks the focus without re-rendering. */
  focusRegionId?: string;
  onFocusAcquire?: () => void;
}

const getExpandIcon = (canExpand: boolean, isExpanded: boolean) => {
  if (!canExpand) return null;
  return isExpanded ? (
    <ChevronUp height={12} width={12} fill={"#3F4A7E"} data-testid="ChevronUp__8ca888" />
  ) : (
    <ChevronDown height={12} width={12} fill={"#3F4A7E"} data-testid="ChevronDown__8ca888" />
  );
};

const getHierarchyIcon = (
  shouldUseTreeMode: boolean,
  eTMETAIcon: string | undefined,
  hasChildren: boolean,
  isExpanded: boolean
) => {
  if (!shouldUseTreeMode) return null;

  if (eTMETAIcon) {
    let svgContent = "";
    try {
      svgContent = atob(eTMETAIcon);
      // Replace black fill with primary blue color to match design system
      // Also handles specific case where fill is set to black or inherited
      svgContent = svgContent.replace(/fill="black"/g, 'fill="#2a1757"');
      // Add logic for paths that might not have fill attribute but rely on default black
      svgContent = svgContent.replace(/<path(?![^>]*fill=)/g, '<path fill="#2a1757"');
    } catch (e) {
      console.error("Error parsing eTMETAIcon SVG", e);
      svgContent = eTMETAIcon; // Fallback to original if decode fails
    }
    const encodedSvg = btoa(svgContent);

    return (
      <img
        src={`data:image/svg+xml;base64,${encodedSvg}`}
        alt=""
        className="min-w-5 min-h-5 w-5 h-5 object-contain"
        data-testid="eTMETAIcon__8ca888"
      />
    );
  }

  if (hasChildren) {
    const Icon = isExpanded ? MinusFolderIcon : PlusFolderFilledIcon;
    return <Icon className="min-w-5 min-h-5" fill={"#2a1757"} data-testid="HierarchyIcon__8ca888" />;
  }

  return <CircleFilledIcon className="min-w-5 min-h-5" fill={"#2a1757"} data-testid="HierarchyIcon__8ca888" />;
};

/** Stable wrapper for TreeColumnFilter — avoids inline component definitions inside useMemo */
const TreeColumnFilterWrapper = ({ column: mrtColumn }: { column: MRT_Column<EntityData> }) => {
  const props = (mrtColumn.columnDef as any)._treeFilterProps;
  if (!props) return null;
  const appliedOptions = props.characteristicsContext ? toAppliedFilterOptions(mrtColumn.getFilterValue()) : undefined;
  return (
    <TreeColumnFilter
      column={props.column}
      entityName={props.entityName}
      tabId={props.tabId}
      characteristicsContext={props.characteristicsContext}
      appliedOptions={appliedOptions}
      onSelectionChange={(_selectedIds: string[], selectedOptions?: FilterOption[]) => {
        const colId = props.column.id || props.column.columnName;
        props.onFilterChange((prev: ColumnFiltersState) => {
          const filtered = prev.filter((f: { id: string }) => f.id !== colId);
          if (selectedOptions && selectedOptions.length > 0) {
            return [...filtered, { id: colId, value: selectedOptions }];
          }
          return filtered;
        });
      }}
      data-testid="TreeColumnFilter__8ca888"
    />
  );
};

interface GridShortcutsProps {
  shortcuts: ShortcutMap;
  gridShortcuts: Omit<Parameters<typeof useGridShortcuts>[0], "enabled">;
  isGridVisible: boolean;
  hasEditingRows: boolean;
  /** Focus region of the grid's tab. Without it, `isFocused` (default: focused) decides. */
  focusRegionId?: string;
  isFocused?: boolean;
}

/**
 * Binds the keyboard shortcuts of the grid. It renders nothing and reads the focus itself, so that
 * moving the focus between tabs (every tab switch) re-renders this leaf and not the whole grid.
 */
const GridShortcuts = ({
  shortcuts,
  gridShortcuts,
  isGridVisible,
  hasEditingRows,
  focusRegionId,
  isFocused,
}: GridShortcutsProps) => {
  const focusScope = useMemo(() => (focusRegionId ? [focusRegionId] : []), [focusRegionId]);
  const { activeFocusId } = useFocusContext(focusScope);
  const hasFocus = focusRegionId ? activeFocusId === focusRegionId : (isFocused ?? true);

  // Enter and the arrow keys of a grid must not take those of a toolbar button or the top bar (ETP-6304)
  useKeyboardShortcuts(shortcuts, !hasEditingRows && hasFocus, { scopeRef: gridShortcuts.containerRef });
  useGridShortcuts({ ...gridShortcuts, enabled: isGridVisible && !hasEditingRows && hasFocus });
  return null;
};

const DynamicTable = ({
  setRecordId,
  onRecordSelection,
  isTreeMode = true,
  isVisible = true,
  isPrimaryView = true,
  isTabCollapsed = false,
  areFiltersDisabled = false,
  uIPattern,
  isFocused,
  focusRegionId,
  onFocusAcquire,
}: DynamicTableProps) => {
  const { sx } = useStyle();
  const { t } = useTranslation();
  const { graph } = useSelected();
  const user = useUserStore((s) => s.user);

  const savedScrollTop = useRef<number>(0);
  const isRestoringScroll = useRef<boolean>(false);
  const isManualSelection = useRef<boolean>(false);

  // Restore scroll position when table becomes visible
  useEffect(() => {
    if (isVisible && tableContainerRef.current && savedScrollTop.current > 0) {
      // Use requestAnimationFrame to ensure layout is complete
      requestAnimationFrame(() => {
        if (!tableContainerRef.current) return;

        // If scroll is already correct, do nothing to avoid triggering scroll events
        if (Math.abs(tableContainerRef.current.scrollTop - savedScrollTop.current) <= 1) {
          return;
        }

        isRestoringScroll.current = true;
        tableContainerRef.current.scrollTop = savedScrollTop.current;

        // Reset restoration flag after a short delay to allow scroll events to settle
        setTimeout(() => {
          isRestoringScroll.current = false;
        }, 100);
      });
    }
  }, [isVisible]);

  // Save scroll position when scrolling
  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    // Don't save scroll position while we are restoring it
    if (isRestoringScroll.current) return;

    const target = event.target as HTMLDivElement;
    if (target) {
      savedScrollTop.current = target.scrollTop;
    }
  }, []);

  // Confirmation dialog hook for user confirmations
  const { confirmationState } = useTableConfirmation();

  // Status modal for showing save errors and success messages
  const { showErrorModal, showSuccessModal, showStatusModal, showWarningModal } = useStatusModal();

  const {
    registerDatasource,
    unregisterDatasource,
    registerRefetchFunction,
    registerRecordsGetter,
    registerHasMoreRecordsGetter,
    registerFetchMore,
    registerUpdateRecord,
    registerAddRecord,
    refetchDatasource,
    setRecordCount,
  } = useDatasourceContext();
  const { registerActions, unregisterActions, registerAttachmentAction, setShouldOpenAttachmentModal } =
    useToolbarCommands();
  const windowIdentifier = useCurrentWindowIdentifier();
  const windowId = useCurrentWindowId();

  // Zustand store — imperative getters
  const getSelectedRecord = useCallback((windowIdentifier: string, tabId: string): string | undefined => {
    return useWindowStore.getState().windows[windowIdentifier]?.tabs[tabId]?.selectedRecord;
  }, []);
  const getTabFormState = useCallback((windowIdentifier: string, tabId: string) => {
    return useWindowStore.getState().windows[windowIdentifier]?.tabs[tabId]?.form;
  }, []);
  const setWindowDirtySource = useWindowStore((s) => s.setWindowDirtySource);
  const { tab, parentTab, parentRecord } = useTabContext();
  const parentContext = useMemo<ParentRecordContext>(
    () => ({ values: parentRecord, fields: parentTab?.fields }),
    [parentRecord, parentTab?.fields]
  );
  const highlightCalloutFields = useCalloutHighlightStore((s) => s.highlightFields);
  const { footer: footerSlot, titleSuffix: titleSuffixSlot } = useTopBarSlots();
  const { slot: toolbarExtrasSlot, isGridVisible } = useToolbarExtrasSlot();
  // Only the root tab of the active window writes its record count in the title (the slots are null otherwise).
  const titleCountSlot = tab.tabLevel === 0 && footerSlot && toolbarExtrasSlot ? titleSuffixSlot : null;
  const { registerRefresh, triggerParentRefreshes } = useTabRefreshContext();
  const { logout } = useUserContext();
  const setLoginErrorText = useUserStore((s) => s.setLoginErrorText);
  const setLoginErrorDescription = useUserStore((s) => s.setLoginErrorDescription);

  // Hook for fetching form initialization data when entering edit mode
  const { fetchInitialData } = useInlineEditInitialization({ tab });

  // Hook for loading TABLEDIR options for inline editing
  const { loadOptions: loadTableDirOptions, isLoading: isLoadingTableDirOptions } = useInlineTableDirOptions({
    tabId: tab.id,
    windowId: tab.window,
    tab: tab,
  });

  const {
    tableColumnFilters,
    tableColumnVisibility,
    tableColumnSorting,
    tableColumnOrder,
    tableColumnGrouping,
    tableColumnSummaries: summaryState,
    setTableColumnGrouping,
    setTableColumnSorting,
    setTableColumnSummaries: setSummaryState,
  } = useTableStatePersistenceTab({
    windowIdentifier,
    tabId: tab.id,
    tabLevel: tab.tabLevel,
  });
  const tabId = tab.id;
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const rowVirtualizerInstanceRef = useRef<MRT_RowVirtualizer | null>(null);

  // Hook for drag & drop file attachments on table rows
  const handleFileDrop = useCallback((files: File[], record: EntityData) => {
    if (files.length > 0) {
      setDropUploadState({
        isOpen: true,
        file: files[0],
        recordId: String(record.id),
        recordIdentifier: record._identifier as string | undefined,
      });
    }
  }, []);

  // Debug: Compare baseColumns with rawColumns from parseColumns

  const clickTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const hasScrolledToSelection = useRef<boolean>(false);
  const previousURLSelection = useRef<string | null>(null);
  const hasRestoredSelection = useRef(false);
  const prevRestorationId = useRef<string | undefined>(undefined);
  const wasVisibleRef = useRef(isVisible);
  // Tracks the last parent record id for which the logical-SR auto-open has
  // fired, so closing the form does not re-trigger for the same parent.
  const srAutoOpenedForParentRef = useRef<string | undefined>(undefined);
  // Tracks the record id the single-record rule last auto-selected, so deselecting it by hand is
  // not immediately undone. Reset whenever the result set stops holding exactly one record, which
  // is what lets the rule fire again after filtering back down to a single result.
  const autoSelectedSingleRecordRef = useRef<string | undefined>(undefined);

  // Use the table data hook
  const {
    displayRecords,
    records,
    columns: baseColumns,
    expanded,
    loading,
    error,
    shouldUseTreeMode,
    treeEntity,
    referencedTableId,
    canMoveTreeNodes,
    hasMoreRecords,
    handleMRTColumnFiltersChange,
    handleMRTColumnVisibilityChange,
    handleMRTSortingChange,
    handleMRTColumnOrderChange,
    handleMRTExpandChange,
    toggleImplicitFilters,
    isImplicitFilterApplied,
    fetchMore,
    refetch,
    removeRecordLocally,
    updateRecordLocally,
    addRecordLocally,
    applyQuickFilter,
    fetchSummary,
    handleDateTextFilterChange,
    getRequestParams,
    defaultSorts,
  } = useTableData({
    isTreeMode,
  });
  // A grid filtered by the id of one record, as a link opens it (classic "single record" filter)
  const hasGridIdFilter = useMemo(() => tableColumnFilters.some((filter) => filter.id === "id"), [tableColumnFilters]);
  const exportCSV = useGridCsvExport({ tab, windowIdentifier, getRequestParams });

  // Auto-open FormView for SR (Single Record) tabs once records are fetched.
  // See getSrAutoOpenDecision for the conditions covered.
  useEffect(() => {
    const decision = getSrAutoOpenDecision({
      uIPattern,
      tab,
      loading,
      displayRecords,
      parentTab,
      parentRecord,
    });
    if (!decision.open) return;
    if (srAutoOpenedForParentRef.current === decision.trackingKey) return;

    srAutoOpenedForParentRef.current = decision.trackingKey;
    setRecordId(decision.recordId);
  }, [uIPattern, tab, loading, displayRecords, parentRecord, parentTab, setRecordId]);

  // Child tabs show their record count as a badge on the tab strip instead of a bar above the grid.
  // Like Classic: with several parent records selected a child tab shows no children, only a message.
  const selectedParents = useSelectedRecords(parentTab ?? undefined);
  const hasMultipleParents = tab.tabLevel > 0 && selectedParents.length > 1;
  const tabCountKey = getTabCountKey(windowIdentifier ?? "", tab.id);
  useTabRecordCount({
    tabCountKey,
    isChildTab: tab.tabLevel > 0,
    hasMultipleParents,
    isLoading: loading,
    loadedRecordsCount: displayRecords.length,
    hasMoreRecords,
  });

  // Summary State (the summary functions live in the window store so saved views can capture them)
  const [summaryResult, setSummaryResult] = useState<Record<string, number | string>>({});
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [headerContextMenuAnchor, setHeaderContextMenuAnchor] = useState<HTMLElement | null>(null);
  const [headerContextMenuColumn, setHeaderContextMenuColumn] = useState<MRT_Column<EntityData> | null>(null);

  const [dropUploadState, setDropUploadState] = useState<{
    isOpen: boolean;
    file: File | null;
    recordId: string | null;
    recordIdentifier?: string;
  }>({
    isOpen: false,
    file: null,
    recordId: null,
    recordIdentifier: undefined,
  });
  const [isUploading, setIsUploading] = useState(false);

  const handleHeaderContextMenu = useCallback(
    (event: React.MouseEvent<HTMLElement>, column: MRT_Column<EntityData>) => {
      event.preventDefault();
      setHeaderContextMenuAnchor(event.currentTarget);
      setHeaderContextMenuColumn(column);
    },
    []
  );

  const handleCloseHeaderContextMenu = useCallback(() => {
    setHeaderContextMenuAnchor(null);
    setHeaderContextMenuColumn(null);
  }, []);

  const handleSetSummary = useCallback(
    (columnId: string, type: SummaryType) => {
      setSummaryState((prev) => ({
        ...prev,
        [columnId]: type,
      }));
    },
    [setSummaryState]
  );

  const handleRemoveSummary = useCallback(
    (columnId: string) => {
      setSummaryState((prev) => {
        const newState = { ...prev };
        delete newState[columnId];
        return newState;
      });
      setSummaryResult((prev) => {
        const newState = { ...prev };
        delete newState[columnId];
        return newState;
      });
    },
    [setSummaryState]
  );

  // Load summary when state, filters, or data change
  // biome-ignore lint/correctness/useExhaustiveDependencies: records is needed to trigger re-fetch
  useEffect(() => {
    const loadSummary = async () => {
      if (Object.keys(summaryState).length === 0) {
        setSummaryResult({});
        return;
      }

      setIsSummaryLoading(true);
      try {
        const result = await fetchSummary(summaryState);
        if (result) {
          setSummaryResult(result);
        } else {
          setSummaryResult({});
        }
      } catch (error) {
        logger.error("Error loading summary:", error);
        setSummaryResult({});
      } finally {
        setIsSummaryLoading(false);
      }
    };

    loadSummary();
  }, [summaryState, fetchSummary, records]);

  const [columnMenuAnchor, setColumnMenuAnchor] = useState<HTMLElement | null>(null);
  const [hasInitialColumnVisibility, setHasInitialColumnVisibility] = useState<boolean>(false);
  const [contextMenu, setContextMenu] = useState<{
    anchorEl: HTMLElement | null;
    cell: MRT_Cell<EntityData> | null;
    row: MRT_Row<EntityData> | null;
  }>({
    anchorEl: null,
    cell: null,
    row: null,
  });

  // Inline editing state management
  // This state tracks which rows are currently being edited, their original and modified data,
  // validation errors, and save status. The editingRowUtils provide helper functions to manage this state.
  const [editingRows, setEditingRows] = useState<EditingRowsState>({});
  const editingRowsRef = useRef<EditingRowsState>({});
  editingRowsRef.current = editingRows; // Keep ref in sync with state
  // Only editable cells read the session while rendering (their read-only logic), so the grid subscribes to it
  // only while a row is being edited: otherwise every SETSESSION answer after a selection change repainted
  // all visible cells. Handlers read the current session when they run.
  const hasEditingRows = Object.keys(editingRows).length > 0;
  const editingSession = useUserStore((s) => (hasEditingRows ? s.session : NO_EDITING_SESSION));

  // Grid grouping (classic "Group by" / "Ungroup"); regrouping is blocked like sorting while rows are being edited
  const canChangeGrouping = useCallback(() => canSortWithEditingRows(editingRowsRef.current), []);
  const showGroupingWarning = useCallback((message: string) => showWarningModal(message), [showWarningModal]);
  const {
    groupedColumnId,
    activeGrouping,
    isGroupingAvailable,
    groupExpanded,
    handleGroupExpandedChange,
    groupBy,
    ungroup,
    getGroupByLabel,
    getUngroupLabel,
  } = useTableGrouping({
    windowId: tab.window,
    columns: baseColumns,
    grouping: tableColumnGrouping,
    setGrouping: setTableColumnGrouping,
    setSorting: setTableColumnSorting,
    records: displayRecords,
    loading,
    shouldUseTreeMode,
    canChangeGrouping,
    showWarning: showGroupingWarning,
  });

  // Report table dirty state to windowStore — read by every unsaved-changes guard.
  // Keyed on real edits, not on merely having a row open for editing: opening the editor
  // and touching nothing must not make the whole window look unsaved.
  const hasDirtyRows = useMemo(() => hasRowsWithUnsavedChanges(editingRows), [editingRows]);
  useEffect(() => {
    const sourceKey = buildDirtySourceKey(DIRTY_SOURCE_KINDS.TABLE, tab.id);
    if (windowIdentifier) {
      setWindowDirtySource(windowIdentifier, sourceKey, hasDirtyRows);
    }
    return () => {
      if (windowIdentifier) {
        setWindowDirtySource(windowIdentifier, sourceKey, false);
      }
    };
  }, [hasDirtyRows, windowIdentifier, tab.id, setWindowDirtySource]);

  // Focus management for inline editing - stored in a ref so that changing the focus target
  // does not invalidate renderDataColumnCell or the columns useMemo (which would rebuild all
  // column defs and re-render every row). Cells still receive the correct value because they
  // re-render when editingRows changes, and at that point they read the ref synchronously.
  const initialFocusCellRef = useRef<{ rowId: string; columnName: string } | null>(null);
  const setInitialFocusCell = useCallback((cell: { rowId: string; columnName: string } | null) => {
    initialFocusCellRef.current = cell;
  }, []);

  // Debug comparison completed - issue identified and resolved

  const [_inlineEditingContextMenu, _setInlineEditingContextMenu] = useState<InlineEditingContextMenu>({
    anchorEl: null,
    cell: null,
    row: null,
    showInlineOptions: false,
  });

  // Create editing row state utilities - memoize with stable ref to prevent recreating functions
  // Use ref instead of state in dependencies to avoid recreation on every state change
  const editingRowUtils = useMemo(
    () => createEditingRowStateUtils(editingRowsRef, setEditingRows),
    [] // Empty deps - only create once, functions use ref for current value
  );

  // State for drop zone overlay
  const [dropTargetState, setDropTargetState] = useState<{
    rect: DOMRect;
    recordId: string;
  } | null>(null);

  // State for pending selection after upload
  const [pendingSelectionId, setPendingSelectionId] = useState<string | null>(null);

  const handleTableUpload = async (file: File, description: string) => {
    if (!dropUploadState.recordId) return;

    setIsUploading(true);
    try {
      const session = useUserStore.getState().session;
      const orgId = session["#AD_Org_ID"] || session.adOrgId;

      if (!orgId) {
        throw new Error("Organization ID not found in session");
      }

      await createAttachment({
        recordId: dropUploadState.recordId,
        tabId: tabId,
        file: file,
        inpDocumentOrg: orgId as string,
        description: description,
      });

      // Fetch ONLY the updated record to avoid full table reload
      try {
        const response = (await datasource.get(tab.entityName, {
          windowId: tab.window,
          tabId: tabId,
          criteria: [{ fieldName: "id", value: dropUploadState.recordId, operator: "equals" }],
          pageSize: 1,
          _operationType: "fetch",
          _noCount: true,
        })) as { data: { response: { data: EntityData[] } } };

        if (response.data?.response?.data?.[0]) {
          const updatedRecord = response.data.response.data[0];
          // Patch the record into the view using optimistic updates
          setOptimisticRecords((prev) => {
            const filtered = prev.filter((r) => String(r.id) !== dropUploadState.recordId);
            return [...filtered, updatedRecord];
          });
        }
      } catch (fetchError) {
        console.error("[Table] Single record fetch failed:", fetchError);
        logger.warn("[Table] Failed to refresh single record, falling back to full refetch", fetchError);
        await refetch();
      }

      // Set pending selection to highlight the row
      setPendingSelectionId(dropUploadState.recordId);

      // Close modal and reset state
      setDropUploadState({
        isOpen: false,
        file: null,
        recordId: null,
        recordIdentifier: undefined,
      });

      // Show success message (optional)
      // showSuccessModal(t("forms.attachments.uploadSuccess"));
    } catch (error) {
      logger.error("[Table] Error uploading attachment:", error);
      showErrorModal(t("forms.attachments.errorAddingAttachment"));
    } finally {
      setIsUploading(false);
    }
  };

  const { getRowDropZoneProps } = useRowDropZone({
    onFileDrop: handleFileDrop,
    onDragStateChange: setDropTargetState,
  });

  // Read-only trees cannot move nodes, as in the Classic UI (canReorderRecords)
  const isTreeNodeDragEnabled = shouldUseTreeMode && canMoveTreeNodes;

  const { dropTarget, draggingRowId, getNodeDragProps, getNodeDropProps } = useTreeNodeDragDrop({
    shouldUseTreeMode: isTreeNodeDragEnabled,
    treeEntity,
    referencedTableId,
    tabId: tab.id,
    displayRecords,
    refetch,
    onError: (message) => showErrorModal(message),
    parentTabRecordId: parentRecord?.id != null ? String(parentRecord.id) : null,
  });

  // Optimistic updates state - tracks pending updates for immediate UI feedback
  const [optimisticRecords, setOptimisticRecords] = useState<EntityData[]>([]);

  // Keyboard navigation manager for inline editing
  const [keyboardNavigationManager, setKeyboardNavigationManager] = useState<KeyboardNavigationManager | null>(null);

  // Performance optimization utilities
  const performanceMonitor = usePerformanceMonitor();
  const memoryManager = useMemoryManager();

  // Accessibility utilities
  const screenReaderAnnouncer = useScreenReaderAnnouncer();

  /**
   * Transfer metadata from original field to editor field
   */
  const enrichFieldWithOriginalMetadata = useCallback(
    (field: Field, column: Column): Field => {
      const fieldKey = column.columnName || column.name;
      const originalField = tab.fields?.[fieldKey];

      if (!originalField) {
        return field;
      }

      if (originalField.isReferencedWindowAccessible !== undefined) {
        field.isReferencedWindowAccessible = originalField.isReferencedWindowAccessible;
      }

      // Transfer callout if present
      if (originalField.column?.callout) {
        field.column = {
          ...field.column,
          callout: originalField.column.callout,
        };
      }

      // Transfer selector configuration
      if (originalField.selector) {
        field.selector = originalField.selector;
      }

      // The editor's column carries no length: text editors need it to cap the input, as in Classic
      copyColumnLength(field, originalField);

      // Use the correct inputName and hqlName from the original field
      field.inputName = originalField.inputName;
      field.hqlName = originalField.hqlName;
      field.displayLogicExpression = originalField.displayLogicExpression;

      return field;
    },
    [tab.fields]
  );

  /**
   * Store field mapping by both col.name and col.columnName
   */
  const storeFieldMapping = useCallback(
    (
      mappings: Map<string, { fieldType: FieldType; field: Field }>,
      column: Column,
      mapping: { fieldType: FieldType; field: Field }
    ): void => {
      mappings.set(column.name, mapping);
      if (column.columnName && column.columnName !== column.name) {
        mappings.set(column.columnName, mapping);
      }
    },
    []
  );

  /**
   * Create field mapping for a single column
   */
  const createColumnFieldMapping = useCallback(
    (column: Column): { fieldType: FieldType; field: Field } => {
      const field = columnToFieldForEditor(column);
      const enrichedField = enrichFieldWithOriginalMetadata(field, column);

      return {
        fieldType: getFieldTypeFromColumn(column),
        field: enrichedField,
      };
    },
    [enrichFieldWithOriginalMetadata]
  );

  // Memoize field conversions for all columns to avoid recalculation on every render
  const columnFieldMappings = useMemo(() => {
    const mappings = new Map<string, { fieldType: FieldType; field: Field }>();

    for (const col of baseColumns) {
      if (col.name === COLUMN_NAMES.ACTIONS) {
        continue;
      }

      const mapping = createColumnFieldMapping(col);
      storeFieldMapping(mappings, col, mapping);
    }

    return mappings;
  }, [baseColumns, createColumnFieldMapping, storeFieldMapping]);

  // Immediate validation function (no debounce)
  const validateFieldImmediate = useCallback(
    (rowId: string, fieldName: string, value: unknown) => {
      performanceMonitor.measure(`validate-field-immediate-${fieldName}`, () => {
        // Use memoized field mapping to avoid column lookup
        const fieldMapping = columnFieldMappings.get(fieldName);
        if (!fieldMapping) return;

        // Use real-time validation with lenient settings for typing
        const validationResult = validateFieldRealTime(fieldMapping.field, value, {
          allowEmpty: true,
          showTypingErrors: false,
        });

        // Use field.name as the validation key to match Save validation and Callout logic
        const validationKey = fieldMapping.field.name || fieldName;

        // Read current errors from the ref (always up-to-date) so this callback
        // doesn't need editingRows in its deps and won't be recreated on every keystroke.
        const currentErrors = editingRowsRef.current[rowId]?.validationErrors || {};
        editingRowUtils.setRowValidationErrors(rowId, {
          ...currentErrors,
          [validationKey]: validationResult.error,
        });
      });
    },
    [columnFieldMappings, editingRowUtils]
  );

  // Create debounced validation function for real-time feedback with performance monitoring
  const debouncedValidateField = useDebouncedCallback((rowId: string, fieldName: string, value: unknown) => {
    validateFieldImmediate(rowId, fieldName, value);
  }, 300);

  // Function to cancel pending validations for specific fields
  const blurValidationTimersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const cancelPendingDebouncedValidations = useCallback(() => {
    // Cancel only the debounced validation, not blur validations
    // Blur validations read current state so they should be safe
    debouncedValidateField.cancel();
  }, [debouncedValidateField]);

  // Cells the user changed whose callout runs when they are left (numbers, text, dates), as in the form view.
  // Callout-applied values never mark a cell, so leaving it afterwards does not run a callout.
  const pendingBlurCalloutsRef = useRef<Map<string, { value: unknown; optionData?: Record<string, unknown> }>>(
    new Map()
  );
  // Set once executeInlineCallout is defined below, so the blur validator can run it without a forward reference.
  const executeInlineCalloutRef = useRef<
    ((rowId: string, field: Field, value: unknown, optionData?: Record<string, unknown>) => Promise<void>) | null
  >(null);

  // Immediate validation function for blur events with performance monitoring
  const validateFieldOnBlur = useCallback(
    (rowId: string, fieldName: string) => {
      // Add a small delay to ensure throttled onChange has completed
      // handleCellValueChange is throttled to 50ms, so we wait 60ms to be safe
      const timerKey = `${rowId}-${fieldName}`;

      // Clear any existing timer for this field
      const existingTimer = blurValidationTimersRef.current.get(timerKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      const timer = setTimeout(() => {
        // Remove from map when executed
        blurValidationTimersRef.current.delete(timerKey);
        performanceMonitor.measure(`validate-field-blur-${fieldName}`, () => {
          // Use memoized field mapping to avoid column lookup
          const fieldMapping = columnFieldMappings.get(fieldName);
          if (!fieldMapping) {
            return;
          }

          // Get the current value from the editing state (not from the closure)
          // This ensures we validate the most recent value after onChange
          const editingData = editingRowUtils.getEditingRowData(rowId);
          if (!editingData) {
            return;
          }

          const currentValue =
            fieldName in editingData.modifiedData
              ? editingData.modifiedData[fieldName]
              : editingData.originalData[fieldName];

          // Only enforce non-empty validation if the field is mandatory
          // Optional fields can be empty
          const validationResult = validateFieldRealTime(fieldMapping.field, currentValue, {
            allowEmpty: !fieldMapping.field.isMandatory,
            showTypingErrors: true,
          });

          // Use field.name as the validation key to match Save validation and Callout logic
          const validationKey = fieldMapping.field.name || fieldName;

          // Update validation errors in state
          const currentErrors = editingData.validationErrors || {};
          editingRowUtils.setRowValidationErrors(rowId, {
            ...currentErrors,
            [validationKey]: validationResult.error,
          });

          // Run the callout of a changed cell now that the user has left it, with its final value
          const calloutKey = `${rowId}:${fieldName}`;
          if (pendingBlurCalloutsRef.current.has(calloutKey)) {
            const pending = pendingBlurCalloutsRef.current.get(calloutKey);
            pendingBlurCalloutsRef.current.delete(calloutKey);
            executeInlineCalloutRef
              .current?.(rowId, fieldMapping.field, currentValue, pending?.optionData)
              ?.catch((error) => logger.error(`[InlineCallout] Error executing callout for ${fieldName}:`, error));
          }
        });
      }, 60); // Wait for throttled onChange to complete (50ms + 10ms buffer)

      // Store the timer so it can be cancelled if needed
      blurValidationTimersRef.current.set(timerKey, timer);
    },
    [columnFieldMappings, editingRowUtils, performanceMonitor]
  );

  // Helper function to get Field by name using the columnFieldMappings cache
  const getFieldByName = useCallback(
    (fieldName: string): Field | undefined => {
      return columnFieldMappings.get(fieldName)?.field;
    },
    [columnFieldMappings]
  );

  // Apply callout values to an editing row
  // Reuses calloutUtils for consistency with FormView's BaseSelector logic
  const applyCalloutValuesToRow = useCallback(
    (rowId: string, columnValues: FormInitializationResponse["columnValues"]) => {
      if (!columnValues) return;

      const editingData = editingRowUtils.getEditingRowData(rowId);
      if (!editingData) return;

      // Cancel pending debounced validations to prevent stale validations
      cancelPendingDebouncedValidations();

      // Process callout column values using shared utility
      const updates = processCalloutColumnValues(columnValues, tab);
      const fieldsByColumnName = getFieldsByColumnName(tab);
      // Row values before the callout, to highlight only the cells it actually changed
      const previousRowValues = { ...editingData.originalData, ...editingData.modifiedData };

      // Apply each update to the editing row
      for (const [columnName, _columnValue] of Object.entries(columnValues)) {
        const targetField = fieldsByColumnName[columnName];
        if (!targetField) continue;

        const update = updates.find((u) => u.fieldName === (targetField.hqlName || columnName));
        if (!update) continue;

        const gridFieldName = update.fieldName; // Use hqlName from update
        const validationKey = targetField.name || gridFieldName;

        // Update field value
        // Pass validationKey to ensure the correct error is cleared
        editingRowUtils.updateCellValue(rowId, gridFieldName, update.value, validationKey);

        // Update identifier if present
        if (update.identifier && update.value && String(update.value) !== update.identifier) {
          editingRowUtils.updateCellValue(rowId, `${gridFieldName}$_identifier`, update.identifier);
        }

        // Update entries if present
        if (update.entries) {
          editingRowUtils.updateCellValue(rowId, `${gridFieldName}$_entries`, update.entries);
        }

        // NOTE: We don't trigger validation here because:
        // 1. updateCellValue already clears the error for this field
        // 2. Any pending blur validations will read the new value from state
        // 3. Triggering validation here can interfere with auto-selection logic
      }

      highlightCalloutFields(
        getGridHighlightScope(tab.id, rowId),
        getCalloutChangedFieldNames(previousRowValues, updates, tab)
      );
    },
    [tab, editingRowUtils, cancelPendingDebouncedValidations, highlightCalloutFields]
  );

  // Execute inline callout for a field
  const executeInlineCallout = useCallback(
    async (rowId: string, field: Field, newValue: unknown, optionData?: Record<string, unknown>) => {
      // Don't execute if field doesn't have callout
      if (!field.column.callout) {
        logger.warn(`[InlineCallout] Field ${field.hqlName} has no callout configured`);
        return;
      }

      // Get current editing row data
      const editingData = editingRowUtils.getEditingRowData(rowId);
      if (!editingData) {
        logger.warn(`[InlineCallout] No editing data found for row ${rowId}`);
        return;
      }

      // Don't execute if we're applying callout values (prevent loops)
      if (editingData.isApplyingCalloutValues) {
        return;
      }

      try {
        // Build payload from current row data
        const fieldsByHqlName = tab?.fields || {};
        const fieldsByColumnName = getFieldsByColumnName(tab);
        const currentRowData = getMergedRowData(editingData);

        const filteredRowData = filterCalloutRowData(currentRowData, fieldsByHqlName);

        // A new row's temporary id ("new_<uuid>") is not a record id: send no key value, as the form does
        const { id: _temporaryId, ...rowDataWithoutId } = filteredRowData;
        const rowDataForPayload = rowId.startsWith("new_") ? rowDataWithoutId : filteredRowData;

        const payload = buildPayloadByInputName(rowDataForPayload, fieldsByHqlName) as Record<string, unknown>;
        // The changed value in the same format as the rest of the payload (dates dd-MM-yyyy, booleans Y/N)
        payload[field.inputName] = buildPayloadByInputName(
          { [field.hqlName]: newValue } as EntityData,
          fieldsByHqlName
        )?.[field.inputName];

        // Extension-module fields (inpem*) run the standard callout chain, as in the form view: the changed
        // column is the standard one and it carries the extension value when the standard field is empty.
        // The grid's field carries the hqlName as columnName; the DB column comes from the tab metadata
        const dbColumnName = tab.fields[field.hqlName]?.columnName ?? field.columnName ?? "";
        const standardChangedColumn = deriveStandardInputName(field.inputName, dbColumnName);
        if (standardChangedColumn && !payload[standardChangedColumn]) {
          payload[standardChangedColumn] = payload[field.inputName];
        }

        const entityKeyColumn = tab.fields.id.columnName;
        const session = useUserStore.getState().session;
        const calloutData = {
          ...session,
          ...payload,
          inpKeyName: fieldsByColumnName[entityKeyColumn].inputName,
          inpTabId: tab.id,
          inpTableId: tab.table,
          inpkeyColumnId: entityKeyColumn,
          keyColumnName: entityKeyColumn,
          _entityName: tab.entityName,
          inpwindowId: tab.window,
          _gridVisibleProperties: buildGridVisibleProperties(tab),
        } as Record<string, unknown>;

        // Selector out-fields (hidden callout inputs and target fields), the same as the form view
        applyOutFields(field, optionData, calloutData, (name, value) =>
          editingRowUtils.updateCellValue(rowId, name, value)
        );

        if (field.inputName === "inpmProductId" && newValue && optionData) {
          addLegacyProductCalloutInputs(calloutData, optionData, parentRecord, session);
        }

        // Execute through global manager

        // Keyed by row and field: the queue keeps one pending call per key, so a key per field let one
        // row's callout replace another row's for the same field.
        await globalCalloutManager.executeCallout(`${rowId}:${field.hqlName}`, async () => {
          // For new records (rowId starts with "new_"), send ROW_ID=null
          const isNewRecord = rowId.startsWith("new_");
          const rowIdForBackend = isNewRecord ? "null" : rowId;

          // Always use MODE=CHANGE like form view does
          // The key is having auxiliary fields initialized (done below)
          const params = new URLSearchParams({
            _action: ACTION_FORM_INITIALIZATION,
            MODE: MODE_CHANGE,
            TAB_ID: tab.id,
            CHANGED_COLUMN: standardChangedColumn || field.inputName,
            ROW_ID: rowIdForBackend,
            PARENT_ID: String(parentRecord?.id || "null"),
          });

          const response = await Metadata.kernelClient.post(`?${params}`, calloutData);

          if (response?.data?.response?.status === FIC_ERROR_STATUS) {
            const errorMsg = response.data.response.error?.message || "Unknown callout error";
            logger.warn(`[InlineCallout] Backend callout error for ${field.hqlName}: ${errorMsg}`);
            showErrorModal(errorMsg);
            return;
          }

          if (response?.data?.columnValues || response?.data?.auxiliaryInputValues) {
            // Mark that we're applying callout values to prevent loops
            editingRowUtils.setCalloutApplying(rowId, true);

            // Suppress other callouts while applying values
            globalCalloutManager.suppress();

            try {
              // Apply column values (field values, identifiers, entries)
              if (response.data.columnValues) {
                applyCalloutValuesToRow(rowId, response.data.columnValues);
              }

              // Apply auxiliary input values (PRODUCTTYPE, isBOM, etc.)
              // These are needed for subsequent callouts to work correctly
              if (response.data.auxiliaryInputValues) {
                for (const [key, valueObj] of Object.entries(response.data.auxiliaryInputValues)) {
                  const { value } = valueObj as { value: unknown };
                  editingRowUtils.updateCellValue(rowId, key, value);
                }
              }
            } finally {
              setTimeout(() => {
                globalCalloutManager.resume();
                editingRowUtils.setCalloutApplying(rowId, false);
              }, 0);
            }
          } else {
            logger.warn(`[InlineCallout] No columnValues or auxiliaryInputValues in response for ${field.hqlName}`);
          }

          showCalloutMessages(response.data?.calloutMessages, showStatusModal);
        });
      } catch (error) {
        logger.error(`[InlineCallout] Error executing callout for ${field.hqlName}:`, error);
      }
    },
    [tab, parentRecord, editingRowUtils, applyCalloutValuesToRow, showErrorModal, showStatusModal]
  );

  executeInlineCalloutRef.current = executeInlineCallout;

  const toggleColumnsDropdown = useCallback(
    (buttonRef?: HTMLElement | null) => {
      if (columnMenuAnchor) {
        setColumnMenuAnchor(null);
      } else {
        setColumnMenuAnchor(buttonRef || null);
      }
    },
    [columnMenuAnchor]
  );

  const handleCloseColumnMenu = useCallback(() => {
    setColumnMenuAnchor(null);
  }, []);

  const handleCellContextMenu = useCallback(
    (event: React.MouseEvent<HTMLTableCellElement>, cell: MRT_Cell<EntityData>, row: MRT_Row<EntityData>) => {
      event.preventDefault();

      setContextMenu({
        anchorEl: event.currentTarget,
        cell,
        row,
      });
    },
    []
  );

  const handleTableBodyContextMenu = useCallback((event: React.MouseEvent) => {
    // Check if the click is on an empty area (not on a row/cell)
    // We detect this by checking if the target is not a table cell or row
    const target = event.target as HTMLElement;
    const isClickOnEmptyArea = !target.closest("tr") && !target.closest("td") && !target.closest("th");

    if (isClickOnEmptyArea) {
      event.preventDefault();

      // Create a temporary anchor element at the mouse position
      // This ensures the menu appears exactly where the user clicked
      const anchorElement = document.createElement("div");
      anchorElement.style.position = "fixed";
      anchorElement.style.left = `${event.clientX}px`;
      anchorElement.style.top = `${event.clientY}px`;
      anchorElement.style.width = "0px";
      anchorElement.style.height = "0px";
      // Mark this as a temporary element so we know to remove it later
      anchorElement.setAttribute("data-context-menu-anchor", "true");
      document.body.appendChild(anchorElement);

      setContextMenu({
        anchorEl: anchorElement,
        cell: null,
        row: null,
      });
    }
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu((prev) => {
      // Only clean up temporary anchor elements that we created
      // IMPORTANT: Do NOT remove table cells that were used as anchors!
      if (prev.anchorEl?.hasAttribute("data-context-menu-anchor")) {
        try {
          // Check if the element is still in the DOM and has a parent before removing
          if (prev.anchorEl.parentNode && document.body.contains(prev.anchorEl)) {
            prev.anchorEl.parentNode.removeChild(prev.anchorEl);
          }
        } catch {
          // Silently ignore if element was already removed
          // Performance: Debug log removed
        }
      }

      return {
        anchorEl: null,
        cell: null,
        row: null,
      };
    });
  }, []);

  const handleFilterByValue = useCallback(
    async (columnId: string, filterId: string, filterValue: string | number, filterLabel: string) => {
      await applyQuickFilter(columnId, filterId, filterValue, filterLabel);
    },
    [applyQuickFilter]
  );

  // Inline editing action handlers
  const handleEditRow = useCallback(
    async (row: MRT_Row<EntityData>) => {
      // Logic based on uIPattern
      // RO: Disable Inline Edit
      if (isRecordEditionBlocked(uIPattern)) {
        logger.warn("[InlineEditing] Editing blocked due to READ_ONLY UIPattern");
        return;
      }

      const rowId = String(row.original.id);

      // Add the row to editing state with original data immediately
      // This ensures the inputs show up right away
      editingRowUtils.addEditingRow(rowId, row.original, false);

      // Set focus to the first editable column (skip 'id' and 'actions')
      const firstEditableColumn = baseColumns.find(
        (col: Column) => col.name !== COLUMN_NAMES.ID && col.name !== COLUMN_NAMES.ACTIONS && col.displayed !== false
      );

      if (firstEditableColumn) {
        setInitialFocusCell({ rowId, columnName: firstEditableColumn.name });
      }

      // Announce editing state change to screen readers
      if (screenReaderAnnouncer) {
        const columnCount = baseColumns.filter((col: Column) => col.name !== COLUMN_NAMES.ACTIONS).length;
        screenReaderAnnouncer.announceEditingStateChange(rowId, true, columnCount);
      }

      // Fetch initialized data in background to get proper values for selectors and other fields
      try {
        const initializedData = await fetchInitialData(rowId, false, row.original);
        if (initializedData) {
          // Check if user hasn't made any modifications yet
          const editingData = editingRowUtils.getEditingRowData(rowId);
          if (editingData && Object.keys(editingData.modifiedData).length === 0) {
            // The record's own values win, as in the form view: the FIC only fills what the grid row
            // lacks (session and auxiliary values, entries, property fields). Its datetimes come back
            // as local time marked "Z", and overwriting the row with them shifted untouched dates.
            const mergedData = {
              ...initializedData,
              ...row.original,
            };

            // Update the editing row with enriched data
            editingRowUtils.addEditingRow(rowId, mergedData, false);
          }
        }
      } catch (error) {
        logger.warn(`[InlineEditing] Failed to fetch initialized data for row ${rowId}:`, error);
        // Continue with original data if initialization fails
      }
    },
    [editingRowUtils, screenReaderAnnouncer, baseColumns, fetchInitialData, uIPattern]
  );

  const handleInsertRow = useCallback(async () => {
    // Logic based on uIPattern
    // RO, SR, ED: Disable Insert
    if (isRecordCreationBlocked(uIPattern)) {
      logger.warn("[InlineEditing] Insert blocked due to UIPattern restrictions");
      return;
    }

    // Classic hides "create record in grid" while the grid is grouped
    if (groupedColumnId) {
      logger.warn("[InlineEditing] Insert blocked while the grid is grouped");
      return;
    }

    // Import utility functions for new row creation
    const { generateNewRowId, createEmptyRowData, insertNewRowAtTop } = await import("./utils/editingRowUtils");

    // Generate a unique ID for the new row
    const newRowId = generateNewRowId();

    // Create empty row data with proper default values based on column metadata
    const emptyRowData = createEmptyRowData(newRowId, baseColumns);

    // Fetch initialized data for new row to get default values and proper field setup
    let finalRowData = emptyRowData;
    try {
      const initializedData = await fetchInitialData(newRowId, true);
      if (initializedData) {
        // Merge empty row data with initialized data, prioritizing initialized values
        finalRowData = {
          ...emptyRowData,
          ...initializedData,
          // Always keep the generated ID for new rows
          id: newRowId,
        };
      }
    } catch (error) {
      logger.warn(`[InlineEditing] Failed to fetch initialized data for new row ${newRowId}:`, error);
      // Continue with empty data if initialization fails
    }

    // Add the new row to editing state first - this automatically sets it to editing mode
    editingRowUtils.addEditingRow(newRowId, finalRowData, true);

    // Set focus to the first editable column for the new row
    const firstEditableColumn = baseColumns.find(
      (col: Column) => col.name !== COLUMN_NAMES.ID && col.name !== COLUMN_NAMES.ACTIONS && col.displayed !== false
    );

    if (firstEditableColumn) {
      setInitialFocusCell({ rowId: newRowId, columnName: firstEditableColumn.name });
    }

    // Add the new row to optimistic records at the top of the grid for immediate visual feedback
    const currentRecords = optimisticRecords.length > 0 ? optimisticRecords : displayRecords;
    const updatedRecords = insertNewRowAtTop(currentRecords, finalRowData);
    setOptimisticRecords(updatedRecords);

    // Announce row insertion to screen readers
    if (screenReaderAnnouncer) {
      screenReaderAnnouncer.announceRowInsertion(newRowId);
    }
  }, [
    editingRowUtils,
    screenReaderAnnouncer,
    baseColumns,
    fetchInitialData,
    uIPattern,
    optimisticRecords,
    displayRecords,
    setInitialFocusCell,
    setOptimisticRecords,
    groupedColumnId,
  ]);

  // Validate an entire row before saving
  const validateRow = useCallback(
    async (rowId: string): Promise<boolean> => {
      const editingRowData = editingRowUtils.getEditingRowData(rowId);
      if (!editingRowData) return false;

      // Import validation utilities
      const { validateNewRowForSave, validateExistingRowForSave, validationErrorsToRecord } = await import(
        "./utils/validationUtils"
      );

      // Get the current merged data for validation
      const currentData: EntityData = {
        ...editingRowData.originalData,
        ...editingRowData.modifiedData,
      } as EntityData;

      let validationResult: RowValidationResult;

      // Use tab.fields instead of baseColumns for validation
      // Fields have hqlName which matches how data is stored in rowData
      const fieldsArray = tab.fields ? Object.values(tab.fields) : [];
      const session = useUserStore.getState().session;
      const isHidden = (field: Field | Column) =>
        "displayLogicExpression" in field &&
        isHiddenByDisplayLogic(field, currentData, session, tab.window, tab.fields, {
          values: parentRecord,
          fields: parentTab?.fields,
        });

      if (editingRowData.isNew) {
        // Use stricter validation for new rows
        validationResult = validateNewRowForSave(fieldsArray, currentData, isHidden);
      } else {
        // Use less strict validation for existing rows
        validationResult = validateExistingRowForSave(
          fieldsArray,
          currentData,
          editingRowData.originalData as EntityData,
          isHidden
        );
      }

      // Convert validation errors to record format and update state
      const validationErrors = validationErrorsToRecord(validationResult.errors || []);
      editingRowUtils.setRowValidationErrors(rowId, validationErrors);

      return validationResult.isValid;
    },
    [editingRowUtils, tab.fields]
  );

  /**
   * Handle validation errors before save. No popup: validateRow already stored the errors, so the
   * invalid cells are marked in red and the row stays in edit.
   */
  const handleValidationErrors = useCallback((rowId: string, _editingRowData: EditingRowData) => {
    logger.warn(`[InlineEditing] Cannot save row ${rowId} due to validation errors`);
  }, []);

  /**
   * Preserve client-side identifiers when merging server data
   */
  const preserveClientSideIdentifiers = useCallback((record: EntityData): Record<string, unknown> => {
    const clientSideIdentifiers: Record<string, unknown> = {};
    for (const key of Object.keys(record)) {
      if (key.endsWith("$_identifier")) {
        clientSideIdentifiers[key] = record[key];
      }
    }
    return clientSideIdentifiers;
  }, []);

  /**
   * Drops rows from the optimistic snapshot once the base records hold their current version.
   * Insert, save and cancel copy every displayed row into the snapshot, and the snapshot hides newer
   * base rows (a refetch, a save from the form view), so it is discarded as soon as no row is edited.
   */
  const releaseOptimisticRows = useCallback(
    (...rowIds: string[]) => {
      const othersEditing = editingRowUtils.getEditingRowIds().some((id) => !rowIds.includes(id));
      setOptimisticRecords((prev) => (othersEditing ? prev.filter((r) => !rowIds.includes(String(r.id))) : []));
    },
    [editingRowUtils]
  );

  /**
   * Handle successful save operation
   */
  const handleSaveSuccess = useCallback(
    (
      rowId: string,
      editingRowData: EditingRowData,
      saveResult: { data?: EntityData; errors?: unknown[] },
      updatedRecords: EntityData[]
    ) => {
      const finalRecords = updatedRecords.map((record) => {
        if (String(record.id) === rowId || (editingRowData.isNew && record.id === rowId)) {
          const clientSideIdentifiers = preserveClientSideIdentifiers(record);
          return { ...(saveResult.data || {}), ...clientSideIdentifiers };
        }
        return record;
      });
      setOptimisticRecords(finalRecords as EntityData[]);

      editingRowUtils.removeEditingRow(rowId);

      // A child row changes its parent (totals, status): refresh the parent levels, as the form's save does
      if (tab.tabLevel > 0) {
        triggerParentRefreshes(tab.tabLevel);
      }

      const successMessage = editingRowData.isNew ? t("common.created") : t("common.saved");
      showSuccessModal(successMessage);

      if (screenReaderAnnouncer) {
        screenReaderAnnouncer.announceSaveOperation(rowId, true, editingRowData.isNew);
      }

      // Fetch the updated single record to get color variables and complex fields back
      (async () => {
        try {
          const extraProperties = buildTabExtraProperties(tab.fields);

          const fetchId = editingRowData.isNew ? saveResult.data?.id : rowId;
          if (!fetchId) {
            await refetch();
            releaseOptimisticRows(rowId);
            return;
          }

          const { datasource } = await import("@workspaceui/api-client/src/api/datasource");
          // Without this the request below is answered from the 30 s response cache: a second save of the
          // same row showed the first save's values and sent its stale `updated` (false stale-object error).
          datasource.clearCacheForEntity(tab.entityName);
          if (parentTab) {
            datasource.clearCacheForEntity(parentTab.entityName);
          }
          const fullRecordResult = (await datasource.get(tab.entityName, {
            criteria: [{ fieldName: "id", operator: "equals", value: fetchId }],
            windowId: tab.window,
            tabId: tab.id,
            pageSize: 1,
            startRow: 0,
            endRow: 1,
            ...(extraProperties ? { _extraProperties: extraProperties } : {}),
          })) as { data: { response?: { data?: EntityData[] } } };

          const completeRecord = fullRecordResult.data?.response?.data?.[0];
          if (completeRecord) {
            if (editingRowData.isNew) {
              addRecordLocally?.(completeRecord);
              removeRecordLocally?.(rowId);
            } else {
              updateRecordLocally?.(rowId, completeRecord);
            }

            // The base records now hold the saved version
            releaseOptimisticRows(rowId, String(completeRecord.id));
          } else {
            await refetch();
            releaseOptimisticRows(rowId);
          }
        } catch (error: unknown) {
          logger.warn("[InlineEditing] Failed to fetch updated record after save:", error);
          await refetch();
          releaseOptimisticRows(rowId);
        }
      })();
    },
    [
      editingRowUtils,
      refetch,
      showSuccessModal,
      screenReaderAnnouncer,
      preserveClientSideIdentifiers,
      tab,
      parentTab,
      releaseOptimisticRows,
      triggerParentRefreshes,
      updateRecordLocally,
      addRecordLocally,
      removeRecordLocally,
    ]
  );

  /**
   * Rollback optimistic update
   */
  const rollbackOptimisticUpdate = useCallback(
    (rowId: string, editingRowData: EditingRowData, records: EntityData[]) => {
      if (editingRowData.isNew) {
        // A new row that failed to save stays on screen, still being edited, so the user can fix it.
        setOptimisticRecords(records);
      } else {
        const rolledBackRecords = records.map((record) =>
          String(record.id) === rowId ? editingRowData.originalData : record
        );
        setOptimisticRecords(rolledBackRecords);
      }
    },
    []
  );

  /**
   * Handle save errors from server
   */
  const handleSaveErrors = useCallback(
    (
      rowId: string,
      editingRowData: EditingRowData,
      saveResult: SaveResult,
      updatedRecords: EntityData[],
      processSaveErrors: (errors: ValidationError[]) => Record<string, string | undefined>,
      getGeneralErrorMessage: (errors: ValidationError[]) => string | undefined
    ) => {
      rollbackOptimisticUpdate(rowId, editingRowData, updatedRecords);

      const fieldErrors = processSaveErrors(saveResult.errors ?? []);
      const generalError = getGeneralErrorMessage(saveResult.errors ?? []);

      editingRowUtils.setRowValidationErrors(rowId, fieldErrors);

      if (generalError) {
        logger.error(`[InlineEditing] Save failed with general error: ${generalError}`);
        const sessionHandlers = { logout, setLoginErrorText, setLoginErrorDescription, t };
        if (!logoutOnSessionSaveError(generalError, sessionHandlers)) {
          notifyStaleObjectAwareError(showErrorModal, generalError, t, () => refetchDatasource(tab.id));
        }
      }

      editingRowUtils.setRowSaving(rowId, false);
      logger.warn(`[InlineEditing] Save failed for row ${rowId} due to server validation errors`);

      if (screenReaderAnnouncer) {
        screenReaderAnnouncer.announceSaveOperation(rowId, false, editingRowData.isNew);
      }
    },
    [
      editingRowUtils,
      showErrorModal,
      screenReaderAnnouncer,
      rollbackOptimisticUpdate,
      t,
      refetchDatasource,
      tab.id,
      logout,
      setLoginErrorText,
      setLoginErrorDescription,
    ]
  );

  /**
   * Handle unexpected errors during save
   */
  const handleSaveException = useCallback(
    (rowId: string, editingRowData: EditingRowData, error: unknown) => {
      const currentRecords = optimisticRecords.length > 0 ? optimisticRecords : displayRecords;
      rollbackOptimisticUpdate(rowId, editingRowData, currentRecords);

      logger.error(`[InlineEditing] Failed to save row ${rowId}:`, error);
      editingRowUtils.setRowSaving(rowId, false);

      const errorMessage = error instanceof Error ? error.message : "An unexpected error occurred";
      editingRowUtils.setRowValidationErrors(rowId, {
        _general: errorMessage,
      });

      notifyStaleObjectAwareError(showErrorModal, errorMessage, t, () => refetchDatasource(tab.id));

      if (screenReaderAnnouncer) {
        screenReaderAnnouncer.announceSaveOperation(rowId, false, editingRowData?.isNew || false);
      }
    },
    [
      editingRowUtils,
      showErrorModal,
      screenReaderAnnouncer,
      optimisticRecords,
      displayRecords,
      rollbackOptimisticUpdate,
      t,
      refetchDatasource,
      tab.id,
    ]
  );

  // Saves in progress, to abort the one of a row the user cancels
  const rowSaveTrackerRef = useRef(createRowSaveTracker());

  // Rows the user is cancelling. The row stays on screen until the cancel finishes (it loads its code first),
  // and removing the focused field can fire the row blur, which saves a new row: none of those may save it.
  const cancelledRowIdsRef = useRef(new Set<string>());

  const saveRowOnce = useCallback(
    async (rowId: string, editingRowData: EditingRowData) => {
      // A row the user cancelled while the save waited (validation, imports) is not editing any more
      const isStillEditing = () => !!editingRowUtils.getEditingRowData(rowId) && !cancelledRowIdsRef.current.has(rowId);

      const isValid = await validateRow(rowId);
      if (!isStillEditing()) return;
      if (!isValid) {
        // validateRow just stored the errors: read them back, the snapshot taken before has none
        handleValidationErrors(rowId, editingRowUtils.getEditingRowData(rowId) ?? editingRowData);
        return;
      }

      const saveSignal = rowSaveTrackerRef.current.begin(rowId);
      try {
        const { saveRecord, createSaveOperation, processSaveErrors, getGeneralErrorMessage, validateRecordBeforeSave } =
          await import("./utils/saveOperations");
        const { createOptimisticUpdateManager } = await import("./utils/optimisticUpdates");
        if (!isStillEditing()) return;

        editingRowUtils.setRowSaving(rowId, true);

        const optimisticManager = createOptimisticUpdateManager();
        const saveOperation = createSaveOperation(rowId, editingRowData);

        const validationResult = validateRecordBeforeSave(saveOperation, baseColumns);
        if (!validationResult.canSave) {
          logger.warn(`[InlineEditing] Final validation failed for row ${rowId}:`, validationResult.errors);
          const fieldErrors = processSaveErrors(validationResult.errors);
          editingRowUtils.setRowValidationErrors(rowId, {
            ...editingRowData.validationErrors,
            ...fieldErrors,
          });
          editingRowUtils.setRowSaving(rowId, false);
          return;
        }

        const optimisticUpdate = editingRowData.isNew
          ? optimisticManager.createOptimisticCreate(rowId, editingRowData)
          : optimisticManager.createOptimisticUpdate(rowId, editingRowData);

        const currentRecords = optimisticRecords.length > 0 ? optimisticRecords : displayRecords;
        const updatedRecords = optimisticManager.applyOptimisticUpdate(currentRecords, optimisticUpdate);
        setOptimisticRecords(updatedRecords);

        // Sent once, never retried: the server may have committed an "add" that failed on the way back,
        // and a business error (trigger, unique key) fails the same way every time.
        const saveResult = await saveRecord({
          saveOperation,
          tab,
          windowMetadata: undefined,
          userId: user?.id || "",
          signal: saveSignal,
        });

        // Cancelled while the request was in flight: the cancel already dropped the row
        if (saveSignal.aborted) return;

        if (saveResult.success && saveResult.data) {
          handleSaveSuccess(rowId, editingRowData, saveResult, updatedRecords);
        } else if (saveResult.errors) {
          handleSaveErrors(
            rowId,
            editingRowData,
            saveResult,
            updatedRecords,
            processSaveErrors,
            getGeneralErrorMessage
          );
        }
      } catch (error) {
        // An aborted request is the user cancelling the row, not a failure to report
        if (saveSignal.aborted) return;
        handleSaveException(rowId, editingRowData, error);
      } finally {
        rowSaveTrackerRef.current.end(rowId, saveSignal);
      }
    },
    [
      editingRowUtils,
      validateRow,
      handleValidationErrors,
      baseColumns,
      optimisticRecords,
      displayRecords,
      tab,
      user?.id,
      handleSaveSuccess,
      handleSaveErrors,
      handleSaveException,
    ]
  );

  // Rows with a save in flight. Enter, the save button and the row's blur can all save the same row
  // within a few milliseconds; a second "add" would insert the record twice.
  const savingRowIdsRef = useRef(new Set<string>());

  const handleSaveRow = useCallback(
    async (rowId: string) => {
      const editingRowData = editingRowUtils.getEditingRowData(rowId);
      if (!editingRowData || savingRowIdsRef.current.has(rowId) || cancelledRowIdsRef.current.has(rowId)) return;
      savingRowIdsRef.current.add(rowId);
      try {
        // A typed cell whose callout waits for its blur (Enter can save before the blur): run it now
        const rowPrefix = `${rowId}:`;
        for (const [calloutKey, pending] of Array.from(pendingBlurCalloutsRef.current.entries())) {
          if (!calloutKey.startsWith(rowPrefix)) continue;
          pendingBlurCalloutsRef.current.delete(calloutKey);
          const fieldName = calloutKey.slice(rowPrefix.length);
          const fieldMapping = columnFieldMappings.get(fieldName);
          const latest = editingRowUtils.getEditingRowData(rowId);
          if (!fieldMapping || !latest) continue;
          const latestValue =
            fieldName in latest.modifiedData ? latest.modifiedData[fieldName] : latest.originalData[fieldName];
          await executeInlineCalloutRef.current?.(rowId, fieldMapping.field, latestValue, pending.optionData);
        }
        // Like the form view, let pending callouts finish first: a save right after picking a product
        // went out without the price, tax and UOM its callout sets.
        const calloutState = globalCalloutManager.getState();
        if (calloutState.isRunning || calloutState.pendingCount > 0 || calloutState.queueLength > 0) {
          await globalCalloutManager.waitForIdle();
        }
        // Cancelled while the callouts ran: the row is gone, saving its old copy would persist it anyway
        const latestRowData = editingRowUtils.getEditingRowData(rowId);
        if (!latestRowData || cancelledRowIdsRef.current.has(rowId)) return;
        await saveRowOnce(rowId, latestRowData);
      } finally {
        savingRowIdsRef.current.delete(rowId);
      }
    },
    [editingRowUtils, saveRowOnce, columnFieldMappings]
  );

  const handleCancelRow = useCallback(
    async (rowId: string) => {
      const editingRowData = editingRowUtils.getEditingRowData(rowId);
      if (!editingRowData) return;

      // A save of this row that is still going, or one that starts before the row is gone, must not persist what
      // the user is discarding
      cancelledRowIdsRef.current.add(rowId);
      rowSaveTrackerRef.current.abort(rowId);

      // Like the classic UI, cancelling (the ✗ button or Escape) drops the row's edits at once, with no
      // confirmation.
      try {
        // Import cancel operations and utility functions dynamically
        const { handleCancelOperation } = await import("./utils/cancelOperations");

        await handleCancelOperation({
          rowId,
          editingRowData,
          removeEditingRow: editingRowUtils.removeEditingRow,
          showConfirmation: false,
          // A cancelled row falls back to its base record (a new row has none and disappears)
          onConfirm: () => releaseOptimisticRows(rowId),
        });
      } catch (error) {
        // The row is still there and editable: it can be saved again
        cancelledRowIdsRef.current.delete(rowId);
        // Error occurred during cancel operation
        logger.error(`[InlineEditing] Error during cancel operation for row ${rowId}:`, error);
      }
      // Kept past the removal for the blur events it causes; an existing row can be edited again afterwards
      setTimeout(() => cancelledRowIdsRef.current.delete(rowId), CANCELLED_ROW_GRACE_MS);
    },
    [editingRowUtils, releaseOptimisticRows]
  );

  // Selections run their callout right away; typed values run it once, when the cell is left (see validateFieldOnBlur).
  const scheduleCellCallout = useStableCallback(
    (
      rowId: string,
      fieldName: string,
      field: Field | undefined,
      value: unknown,
      optionData?: Record<string, unknown>
    ) => {
      if (!field?.column.callout) return;
      if (isImmediateCalloutReference(field.column.reference)) {
        executeInlineCallout(rowId, field, value, optionData).catch((error) => {
          logger.error(`[InlineCallout] Error executing callout for ${fieldName}:`, error);
        });
        return;
      }
      pendingBlurCalloutsRef.current.set(`${rowId}:${fieldName}`, { value, optionData });
    }
  );

  // Applied on every change, never throttled: a throttle dropped the last keystrokes (a barcode
  // scanner types a whole code and Enter at once) and saved a truncated value.
  const handleCellValueChange = useStableCallback(
    (rowId: string, fieldName: string, value: unknown, optionData?: Record<string, unknown>, field?: Field) => {
      performanceMonitor.measure(`cell-value-change-${fieldName}`, () => {
        // Log incoming parameters to debug

        // Determine the key used for validation (usually field.name/columnName)
        // If field is provided, use its name, otherwise fallback to fieldName (which is fieldKey)
        const validationKey = field?.name || fieldName;

        // Update the cell value immediately
        // Pass validationKey to ensure the correct error is cleared
        editingRowUtils.updateCellValue(rowId, fieldName, value, validationKey);

        // For TABLEDIR fields, also store the identifier and any nested field values
        // Note: We don't create synthetic entries here for user selections,
        // only for callout values, to avoid overwriting the full options list
        if (optionData && typeof optionData === "object") {
          const optionLabel = "label" in optionData ? optionData.label : undefined;
          if (optionLabel) {
            editingRowUtils.updateCellValue(rowId, `${fieldName}$_identifier`, optionLabel);
          }

          // Store any nested field values (like product$id for ProductByPriceAndWarehouse)
          // These are needed for proper payload construction
          for (const [key, val] of Object.entries(optionData)) {
            // Skip already saved fields and metadata fields
            if (key === "id" || key === "value" || key === "label" || key.startsWith("_")) continue;

            // Save nested fields that might be needed (like product$id, bpid, etc.)
            if (key.includes("$")) {
              editingRowUtils.updateCellValue(rowId, key, val);
            }
          }
        }

        // Trigger debounced validation for real-time feedback
        // Use fieldName (fieldKey) to lookup the field mapping in debouncedValidateField
        // The function will internally use field.name as the validation error key
        debouncedValidateField(rowId, fieldName, value);

        // Execute callout if field has one
        // Use the provided field object if available, otherwise try to find by name
        scheduleCellCallout(rowId, fieldName, field || getFieldByName(fieldName), value, optionData);
      });
    }
  );

  // Context menu action handlers
  const handleContextMenuEditRow = useCallback(() => {
    if (contextMenu.row) {
      handleEditRow(contextMenu.row);
    }
  }, [contextMenu.row, handleEditRow]);

  const handleContextMenuInsertRow = useCallback(() => {
    handleInsertRow();
  }, [handleInsertRow]);

  const handleContextMenuNewRecord = useCallback(() => {
    // Same restriction as the inline insert: RO, SR and ED tabs cannot create records
    if (isRecordCreationBlocked(uIPattern)) {
      logger.warn("[InlineEditing] New record blocked due to UIPattern restrictions");
      return;
    }
    // Open form view in new mode
    setRecordId(NEW_RECORD_ID);
  }, [setRecordId, uIPattern]);

  const renderFirstColumnCell = useCallback(
    ({
      renderedCellValue,
      row,
      table,
      originalCell,
      shouldUseTreeMode,
    }: {
      renderedCellValue: React.ReactNode;
      row: MRT_Row<EntityData>;
      table: MRT_TableInstance<EntityData>;
      originalCell?: unknown;
      shouldUseTreeMode: boolean;
    }) => {
      const hasChildren = row.original.showDropIcon === true;
      const canExpand = shouldUseTreeMode && hasChildren;
      const isExpanded = row.getIsExpanded();
      const isSelected = row.getIsSelected();
      const eTMETAIcon = row.original.eTMETAIcon as string | undefined;
      const isSummary = row.original.summaryLevel === true;

      const expandIcon = getExpandIcon(canExpand, isExpanded);
      const HierarchyIcon = getHierarchyIcon(shouldUseTreeMode, eTMETAIcon, hasChildren, isExpanded);

      if (shouldUseTreeMode) {
        return (
          <div className="flex items-center gap-2 w-full">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (canExpand) {
                    row.toggleExpanded();
                  }
                }}
                className="bg-transparent border-0 cursor-pointer p-0.5 flex items-center justify-center min-w-5 min-h-5 rounded-full shadow-[0px_2.5px_6.25px_0px_rgba(0,3,13,0.1)]">
                {expandIcon}
              </button>
            ) : (
              <div className="w-5 h-5" />
            )}
            <div className="relative flex items-end">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={(e) => {
                  e.stopPropagation();
                  row.toggleSelected();
                }}
                className="min-w-4 min-h-4 cursor-pointer rounded border-[1.67px] border-[rgba(0,3,13,0.4)] appearance-none bg-white checked:bg-[#2a1757] checked:border-[#2a1757]"
              />
              {isSelected && (
                <CheckIcon
                  className="absolute top-0.5 left-0.5 w-3 h-3 pointer-events-none fill-white"
                  data-testid="CheckIcon__8ca888"
                />
              )}
            </div>
            {HierarchyIcon}
            <span className={`flex-1 min-w-0 truncate ${isSummary ? "font-bold" : ""}`}>
              {originalCell && typeof originalCell === "function"
                ? originalCell({ renderedCellValue, row, table })
                : renderedCellValue}
            </span>
          </div>
        );
      }

      return (
        <span className={`flex-1 min-w-0 truncate ${isSummary ? "font-bold" : ""}`}>
          {originalCell && typeof originalCell === "function"
            ? originalCell({ renderedCellValue, row, table })
            : renderedCellValue}
        </span>
      );
    },
    []
  );

  /**
   * Selects the row in the grid and opens its record in form view.
   *
   * Shared by the row double click, the Enter shortcut and the actions column "open form" button so
   * the three entry points always leave the same grid selection behind, which is what keeps the row
   * highlighted when the user comes back from the form to the grid.
   */
  const openRecordInFormView = useCallback(
    (record: EntityData, tableInstance: MRT_TableInstance<EntityData>) => {
      // A transition lets the click return at once while the form renders, instead of blocking the
      // input until the whole form tree is built.
      startTransition(() => {
        openRecordInForm({
          record,
          tab,
          graph,
          windowIdentifier,
          getSelectedRecord,
          setRecordId,
          selectRow: (recordId: string) => {
            // Mirrors the single click path: flag the change as user driven so the auto scroll effect
            // does not fight the current viewport, and replace (never merge) the previous selection so
            // the highlighted row and the opened record can never diverge.
            isManualSelection.current = true;
            tableInstance.setRowSelection({ [recordId]: true });
          },
        });
      });
    },
    [tab, graph, windowIdentifier, getSelectedRecord, setRecordId]
  );

  // Stable Cell renderer for actions column - extracted to prevent component remounts
  const renderActionsColumnCell = useCallback(
    ({ row, table }: { row: MRT_Row<EntityData>; table: MRT_TableInstance<EntityData> }) => (
      <ActionsColumnCell
        row={row}
        editingRowUtils={editingRowUtils}
        handleEditRow={handleEditRow}
        handleSaveRow={handleSaveRow}
        handleCancelRow={handleCancelRow}
        onOpenForm={() => openRecordInFormView(row.original, table)}
        uIPattern={uIPattern}
        data-testid="ActionsColumnCell__8ca888"
      />
    ),
    [editingRowUtils, handleEditRow, handleSaveRow, handleCancelRow, openRecordInFormView, uIPattern]
  );

  // Stable Cell renderer for data columns - reads column metadata from column object
  // This avoids creating new inline functions in the columns useMemo
  const renderDataColumnCell = useCallback(
    ({
      renderedCellValue,
      row,
      table,
      column,
    }: {
      renderedCellValue: React.ReactNode;
      row: MRT_Row<EntityData>;
      table: MRT_TableInstance<EntityData>;
      column: MRT_Column<EntityData>;
    }) => {
      // Access column metadata stored during column mapping
      // Cast through unknown first to satisfy TypeScript's overlap check
      const columnDef = column.columnDef as unknown as Column & {
        _originalCell?: (props: {
          renderedCellValue: React.ReactNode;
          row: MRT_Row<EntityData>;
          table: MRT_TableInstance<EntityData>;
        }) => React.ReactNode;
        _columnRef: Column;
        _shouldUseTreeMode?: boolean;
      };
      const col = columnDef._columnRef;
      const originalCell = columnDef._originalCell;
      const shouldUseTreeMode = columnDef._shouldUseTreeMode ?? false;

      // Create the base cell content using DataColumnCell
      const cellContent = (
        <DataColumnCell
          renderedCellValue={renderedCellValue}
          row={row}
          table={table}
          col={col}
          originalCell={originalCell}
          editingRowUtils={editingRowUtils}
          columnFieldMappings={columnFieldMappings}
          initialFocusCell={initialFocusCellRef.current}
          session={editingSession}
          keyboardNavigationManager={keyboardNavigationManager}
          handleCellValueChange={handleCellValueChange}
          validateFieldOnBlur={validateFieldOnBlur}
          setInitialFocusCell={setInitialFocusCell}
          loadTableDirOptions={loadTableDirOptions}
          isLoadingTableDirOptions={isLoadingTableDirOptions}
          windowId={tab.window}
          tabId={tab.id}
          tabFields={tab.fields}
          parentContext={parentContext}
          data-testid="DataColumnCell__8ca888"
        />
      );

      // For the first data column with tree mode, wrap content with tree view controls
      if (shouldUseTreeMode) {
        return renderFirstColumnCell({
          renderedCellValue: cellContent,
          row,
          table,
          originalCell: undefined, // Already handled by DataColumnCell
          shouldUseTreeMode,
        });
      }

      return cellContent;
    },
    [
      editingRowUtils,
      columnFieldMappings,
      editingSession,
      keyboardNavigationManager,
      handleCellValueChange,
      validateFieldOnBlur,
      loadTableDirOptions,
      isLoadingTableDirOptions,
      renderFirstColumnCell,
      tab.window,
      tab.id,
      parentContext,
    ]
  );

  // Use optimistic records if available, otherwise use display records
  // Merge optimistic updates with base records while preserving sort order and table features
  const effectiveRecords = useMemo(() => {
    // Several parents selected: like Classic, no children are listed (an empty-state message explains why).
    if (hasMultipleParents) {
      return [];
    }

    if (optimisticRecords.length === 0) {
      return displayRecords;
    }

    // Use compatibility utility to merge records properly
    return mergeOptimisticRecordsWithSort(displayRecords, optimisticRecords, editingRows);
  }, [hasMultipleParents, optimisticRecords, displayRecords, editingRows]);

  const columns = useMemo(() => {
    if (!baseColumns.length) {
      return baseColumns;
    }

    const modifiedColumns = baseColumns.map((col: Column) => {
      const column = { ...col };
      const originalCell = column.Cell as
        | ((props: {
            renderedCellValue: React.ReactNode;
            row: MRT_Row<EntityData>;
            table: MRT_TableInstance<EntityData>;
          }) => React.ReactNode)
        | undefined;

      // Store metadata on the column for the stable Cell renderer to access
      // This avoids creating new inline functions on each useMemo recalculation
      (column as Column & { _originalCell?: typeof originalCell; _columnRef: Column })._originalCell = originalCell;
      (column as Column & { _columnRef: Column })._columnRef = col;

      // Use stable callback reference instead of inline function
      column.Cell = renderDataColumnCell;

      // Group header rendering, locking of the grouped column and group subtotals
      Object.assign(column, getGroupingColumnProps(col, { groupedColumnId, summaryType: summaryState[col.id] }));

      // Tree reference columns get a tree-aware dropdown filter instead of text
      const ref = col.column?.reference;
      if (ref === FIELD_REFERENCE_CODES.TREE_REFERENCE.id || ref === FIELD_REFERENCE_CODES.PRODUCT_CHARACTERISTICS.id) {
        column.enableColumnFilter = true;
        // Store props on column for the stable TreeColumnFilterWrapper to read
        (column as Record<string, unknown>)._treeFilterProps = {
          column: col,
          entityName: tab.entityName,
          tabId: tab.id,
          onFilterChange: handleMRTColumnFiltersChange,
          characteristicsContext: buildGridCharacteristicsContext(ref, tab.entityName, getRequestParams),
        };
        column.Filter = TreeColumnFilterWrapper;
      }

      return column;
    });

    // Add actions column as the first column
    const actionsColumn = {
      id: COLUMN_NAMES.ACTIONS,
      header: t("table.mrt.actions"),
      accessorFn: () => "", // Actions column doesn't need data
      columnName: COLUMN_NAMES.ACTIONS,
      name: COLUMN_NAMES.ACTIONS,
      _identifier: COLUMN_NAMES.ACTIONS,
      size: 100,
      minSize: 80,
      maxSize: 120,
      enableSorting: false,
      enableColumnFilter: false,
      enableGlobalFilter: false,
      enableColumnActions: false,
      enableResizing: true,
      enablePinning: false, // Disable user pinning control
      columnDefType: "display" as const,
      referencedTabId: null,
      Cell: renderActionsColumnCell,
    };

    // Insert actions column at the very beginning
    modifiedColumns.unshift(actionsColumn);

    // Apply tree rendering to the first DISPLAYED data column
    // We search for the first column after the actions column (index 0) that is displayed
    const firstDisplayedDataColumnIndex = modifiedColumns.findIndex((col, index) => {
      if (index <= 0) return false;

      // Check column definition visibility
      if (col.displayed === false) return false;

      // Check current visibility state (if defined)
      // Check both id and name as they might be used as keys
      const id = col.id;
      const name = col.name;

      if (tableColumnVisibility) {
        if (name && tableColumnVisibility[name] === false) return false;
        if (id && tableColumnVisibility[id] === false) return false;
      }

      return true;
    });

    if (firstDisplayedDataColumnIndex !== -1) {
      const firstDataColumn = { ...modifiedColumns[firstDisplayedDataColumnIndex] };

      if (shouldUseTreeMode) {
        firstDataColumn.size = 300;
        firstDataColumn.minSize = 250;
        firstDataColumn.maxSize = 500;
      }

      // Store tree mode flag on the column for the stable renderer to access
      (firstDataColumn as Column & { _shouldUseTreeMode: boolean })._shouldUseTreeMode = shouldUseTreeMode;

      modifiedColumns[firstDisplayedDataColumnIndex] = firstDataColumn;
    }

    return modifiedColumns;
  }, [
    baseColumns,
    shouldUseTreeMode,
    renderActionsColumnCell,
    renderDataColumnCell,
    tableColumnVisibility,
    tab.entityName,
    tab.id,
    handleMRTColumnFiltersChange,
    groupedColumnId,
    summaryState,
    getRequestParams,
  ]);

  // Helper function to check if a row is being edited

  // Get editing data for a specific row

  // Initialize row selection from URL parameters with proper validation and logging
  const urlBasedRowSelection = useMemo(() => {
    if (!windowId || windowId !== tab.window) {
      return {};
    }

    // Get the selected record from URL for this specific tab
    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (!urlSelectedId) {
      return {};
    }

    // Validate that the record exists in current dataset
    const recordExists = records?.some((record: EntityData) => String(record.id) === urlSelectedId);
    if (recordExists) {
      return { [urlSelectedId]: true };
    }

    return {};
  }, [windowId, windowIdentifier, getSelectedRecord, tab.id, tab.window, records]);

  /** Track URL selection changes to detect direct navigation */
  useEffect(() => {
    if (!windowId || windowId !== tab.window || !windowIdentifier) {
      return;
    }

    // While the rows load the grid has none: the selection is checked against them once they are there. A grid that
    // mounts again (the header after deleting a record from a form) would otherwise take its own selection for a
    // record that does not exist (ETC-60)
    if (loading) {
      return;
    }

    const currentURLSelection = getSelectedRecord(windowIdentifier, tab.id);

    // Detect URL-driven navigation (direct links, browser back/forward)
    if (currentURLSelection !== previousURLSelection.current && currentURLSelection) {
      const recordExists = records?.some((record: EntityData) => String(record.id) === currentURLSelection);

      if (recordExists) {
        // Only reset scroll flag if this was NOT a manual selection
        // This prevents jumping when the user manually clicks a row
        if (!isManualSelection.current) {
          hasScrolledToSelection.current = false;
        } else {
          // Reset the manual selection flag for next time
          isManualSelection.current = false;
        }
      } else {
        logger.warn(`[URLNavigation] URL navigation to invalid record: ${currentURLSelection}`);
        // Always try to scroll if we navigated to a record that doesn't exist (might load later)
        hasScrolledToSelection.current = false;
      }
    }

    if (currentURLSelection) {
      previousURLSelection.current = currentURLSelection;
    }
  }, [windowId, windowIdentifier, getSelectedRecord, tab.id, tab.window, records, loading]);

  const handleTableSelectionChange = useCallback(
    (recordId: string) => {
      if (recordId) {
      } else {
      }

      if (onRecordSelection) {
        onRecordSelection(recordId);
      }
    },
    [onRecordSelection, tab.id]
  );

  const recordRowProps = useCallback<RowProps>(
    ({ row, table }) => {
      const record = row.original as Record<string, never>;
      const isSelected = row.getIsSelected();
      const rowId = String(record.id);
      const editingData = editingRowUtils.getEditingRowData(rowId);
      const isEditing = editingRowUtils.isRowEditing(rowId);
      const hasErrors = editingData ? Object.values(editingData.validationErrors).some((error) => error) : false;
      const isSaving = editingData?.isSaving || false;

      // Determine row CSS classes for visual feedback
      let rowClassName = "";
      if (isEditing) {
        if (isSaving) {
          rowClassName = "table-row-saving";
        } else if (hasErrors) {
          rowClassName = "table-row-error";
        } else {
          rowClassName = "table-row-editing";
        }
      }

      // Conditional styling for document status
      const VOIDED_STATUS = "VO";
      const recordData = record as Record<string, unknown> | undefined;
      const docStatus = recordData?.docStatus as string | undefined;
      const isActive = recordData?.active;
      if (docStatus === VOIDED_STATUS) {
        rowClassName = `${rowClassName} table-row-voided`.trim();
      } else if (isActive === false || isActive === "N") {
        rowClassName = `${rowClassName} table-row-inactive`.trim();
      }

      // Determine drop target overlay styling for drag and drop interactions
      let dropIndicatorClass = "";
      if (shouldUseTreeMode && dropTarget?.id === rowId) {
        dropIndicatorClass =
          dropTarget.position === "on" ? "drop-target-overlay" : `drop-indicator-${dropTarget.position}`;
      }

      return {
        onClick: (event) => {
          const target = event.target as HTMLElement;
          // Prevent row selection when clicking on input elements or buttons
          if (
            target.tagName === "INPUT" ||
            target.tagName === "BUTTON" ||
            target.closest("button") ||
            target.closest(".inline-edit-cell-container")
          ) {
            return;
          }

          // Like the classic UI: clicking a different row saves the row being edited, in every tab
          const rowToSave = getRowToSaveOnRowClick(
            rowId,
            editingRowUtils.getEditingRowIds(),
            (id) => !!editingRowUtils.getEditingRowData(id)?.hasUnsavedChanges
          );
          if (rowToSave) {
            handleSaveRow(rowToSave);
            return;
          }

          // Don't allow row selection changes while editing (to prevent accidental data loss)
          if (isEditing) {
            return;
          }

          // Transfer DOM focus to the table container so keyboard shortcuts work
          onFocusAcquire?.();
          tableContainerRef.current?.focus();

          // Clear any existing timeout for this row
          const existingTimeout = clickTimeoutsRef.current.get(rowId);
          if (existingTimeout) {
            clearTimeout(existingTimeout);
            clickTimeoutsRef.current.delete(rowId);
          }

          // Set a new timeout for single click action
          const timeout = setTimeout(() => {
            isManualSelection.current = true;
            if (event.ctrlKey || event.metaKey) {
              row.toggleSelected();
            } else {
              table.setRowSelection({});
              row.toggleSelected(true);
            }
            clickTimeoutsRef.current.delete(rowId);
          }, 250);

          clickTimeoutsRef.current.set(rowId, timeout);
        },

        onDoubleClick: (event) => {
          const target = event.target as HTMLElement;
          // Prevent form navigation when double-clicking on input elements or buttons
          if (
            target.tagName === "INPUT" ||
            target.tagName === "BUTTON" ||
            target.closest("button") ||
            target.closest(".inline-edit-cell-container")
          ) {
            return;
          }

          // Don't allow form navigation while editing (to prevent data loss)
          if (isEditing) {
            return;
          }

          event.stopPropagation();

          // Cancel ALL pending timeouts to prevent single click execution
          for (const timeout of clickTimeoutsRef.current.values()) {
            clearTimeout(timeout);
            clickTimeoutsRef.current.delete(rowId);
          }
          clickTimeoutsRef.current.clear();

          // Select the row and navigate to form view. Selecting is what keeps the record
          // highlighted when the user comes back to the grid.
          openRecordInFormView(row.original, table);
        },

        // File attachment drag & drop props
        ...(() => {
          const fileDrop = getRowDropZoneProps(record as EntityData);
          const nodeDrag = getNodeDragProps(record as EntityData);
          const nodeDrop = getNodeDropProps(record as EntityData);
          return {
            // Make rows draggable in tree mode for node reordering/reparenting
            draggable: isTreeNodeDragEnabled,
            onDragStart: nodeDrag.onDragStart,
            onDragEnd: nodeDrag.onDragEnd,
            // File drop uses onDragEnter; tree drop does not need it
            onDragEnter: fileDrop.onDragEnter,
            // Route onDragOver, onDragLeave, onDrop to the correct handler
            // based on what is being dragged (tree node vs file)
            onDragOver: (e: React.DragEvent<HTMLTableRowElement>) => {
              if (e.dataTransfer.types.includes(TREE_DRAG_TYPE)) {
                nodeDrop.onDragOver?.(e);
              } else {
                fileDrop.onDragOver?.(e);
              }
            },
            onDragLeave: (e: React.DragEvent<HTMLTableRowElement>) => {
              if (e.dataTransfer.types.includes(TREE_DRAG_TYPE)) {
                nodeDrop.onDragLeave?.(e);
              } else {
                fileDrop.onDragLeave?.(e);
              }
            },
            onDrop: (e: React.DragEvent<HTMLTableRowElement>) => {
              if (e.dataTransfer.types.includes(TREE_DRAG_TYPE)) {
                nodeDrop.onDrop?.(e);
              } else {
                fileDrop.onDrop?.(e);
              }
            },
          };
        })(),

        onBlur: (e: React.FocusEvent<HTMLTableRowElement>) => {
          // Dropdowns and dialogs the row opens render in a portal, outside the <tr>, but React still
          // bubbles their focus events here. Focus moving into one of them, or leaving one, does not
          // leave the row: a new row was saved as soon as its dropdown's search box took the focus.
          const next = e.relatedTarget as Element | null;
          if (e.currentTarget.contains(next) || next?.closest(ROW_POPUP_SELECTOR)) return;
          if (!e.currentTarget.contains(e.target as Node)) return;
          // An existing row with pending edits is saved when left, whatever the tab's UI pattern
          if (
            shouldSaveOnRowBlur(!!editingData?.isNew, !!editingRowUtils.getEditingRowData(rowId)?.hasUnsavedChanges)
          ) {
            handleSaveRow(rowId);
          }
        },

        sx: {
          ...(isSelected && {
            ...sx.rowSelected,
          }),
        },
        // Apply drag source / drop-target CSS classes via React state so that React's
        // reconciler manages the className and never overwrites our changes.
        className: [
          rowClassName,
          shouldUseTreeMode && draggingRowId === rowId ? "tree-node-dragging" : "",
          dropIndicatorClass,
        ]
          .filter(Boolean)
          .join(" "),
        row,
        table,
      };
    },
    [
      openRecordInFormView,
      sx.rowSelected,
      editingRowUtils,
      getRowDropZoneProps,
      isTreeNodeDragEnabled,
      draggingRowId,
      dropTarget,
      getNodeDragProps,
      getNodeDropProps,
      handleSaveRow,
    ]
  );

  // Group header rows only expand/collapse: their `original` is the group's first record
  const rowProps = useCallback<RowProps>(
    (props) => (isGroupRow(props.row) ? getGroupRowProps(props.row, props.table) : recordRowProps(props)),
    [recordRowProps]
  );

  const renderEmptyRowsFallback = useCallback(
    ({ table }: { table: MRT_TableInstance<EntityData> }) => {
      if (loading) {
        return null;
      }
      return (
        <EmptyState
          table={table}
          onContextMenu={handleTableBodyContextMenu}
          onInsertRow={handleInsertRow}
          uIPattern={uIPattern}
          multipleParents={hasMultipleParents}
          data-testid="EmptyState__8ca888"
        />
      );
    },
    [handleTableBodyContextMenu, handleInsertRow, loading, uIPattern, hasMultipleParents]
  );

  const fetchMoreOnBottomReached = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      handleScroll(event);
      const containerRefElement = event.target as HTMLDivElement;

      // Ensure the container has height (is visible) and has scrollable content before fetching more
      if (containerRefElement && isGridBottomReached(containerRefElement) && !loading && hasMoreRecords) {
        fetchMore();
      }
    },
    [fetchMore, hasMoreRecords, loading, handleScroll]
  );

  // Without a scroll bar the grid can never be scrolled to the bottom, so it fills its height by itself.
  useFillGridViewport({
    containerRef: tableContainerRef,
    recordCount: effectiveRecords.length,
    loading,
    hasMoreRecords,
    error,
    fetchMore,
  });

  // Generate ARIA attributes for the table container
  const editingRowsCount = Object.keys(editingRows).length;

  const tableAriaAttributes = useMemo(
    () =>
      generateAriaAttributes.tableContainer(effectiveRecords.length, editingRowsCount, t("table.actions.tableLabel")),
    [effectiveRecords.length, editingRowsCount, t]
  );

  const muiTablePaperProps = useMemo(
    () => ({
      sx: sx.tablePaper,
      ...tableAriaAttributes,
    }),
    [sx.tablePaper, tableAriaAttributes]
  );

  const muiTableHeadCellPropsWithContextMenu = useCallback(
    ({ column }: { column: MRT_Column<EntityData>; table: MRT_TableInstance<EntityData> }) => ({
      sx: {
        ...sx.tableHeadCell,
      },
      onContextMenu: (e: React.MouseEvent<HTMLElement>) => handleHeaderContextMenu(e, column),
    }),
    [sx.tableHeadCell, handleHeaderContextMenu]
  );

  const muiTableContainerProps = useMemo(
    () => ({
      ref: tableContainerRef,
      tabIndex: -1,
      className: "grid-scrollbar",
      // Marks this container as where the grid pane hands the DOM focus over:
      // row arrows and Enter only fire while the focus lives inside it.
      [GRID_FOCUS_TARGET_ATTRIBUTE]: "",
      sx: { flex: 1, maxHeight: "100%", outline: "none" },
      onScroll: fetchMoreOnBottomReached,
    }),
    [fetchMoreOnBottomReached]
  );

  const muiSelectAllCheckboxProps = useMemo(() => {
    if (hasMoreRecords || editingRowsCount > 0) {
      return {
        disabled: true,
        sx: {
          "&.Mui-disabled": {
            pointerEvents: "auto",
            cursor: "not-allowed",
          },
        },
        title: editingRowsCount > 0 ? "Select All disabled during editing" : t("table.selectAll.disabledTooltip"),
      };
    }
    return {
      disabled: false,
      title: t("table.selectAll.enabledTooltip"),
    };
  }, [hasMoreRecords, editingRowsCount, t]);

  const handleColumnFiltersChange = useCallback(
    (updaterOrValue: Updater<ColumnFiltersState>) => {
      // Check if filtering is safe with current editing state - use ref to avoid dependency
      if (!canFilterWithEditingRows(editingRowsRef.current)) {
        logger.warn("[TableCompatibility] Filtering blocked due to unsaved changes");
        return;
      }
      handleMRTColumnFiltersChange(updaterOrValue);
    },
    [handleMRTColumnFiltersChange]
  );

  const {
    columnSizing,
    columnPinning,
    handleColumnSizingChange,
    handleColumnPinningChange,
    handleColumnOrderChange,
    scheduleColumnSave,
  } = useColumnLayout({
    windowIdentifier,
    tabId: tab.id,
    tabLevel: tab.tabLevel,
    columnOrder: tableColumnOrder,
    onColumnOrderChange: handleMRTColumnOrderChange,
    defaultSorts,
  });

  const handleColumnVisibilityChange = useCallback(
    (updaterOrValue: MRT_VisibilityState | ((prev: MRT_VisibilityState) => MRT_VisibilityState)) => {
      // Manage initial visibility to avoid overwriting saved state on first render
      if (!hasInitialColumnVisibility) {
        setHasInitialColumnVisibility(true);
        const isEmptyVisibility = isEmptyObject(tableColumnVisibility);
        if (!isEmptyVisibility) return;
        // MRT's first callback seeds the grid; it is not a change made by the user
        handleMRTColumnVisibilityChange(updaterOrValue);
        return;
      }
      // The column menu re-sends the current state when it mounts: nothing changed, so there is
      // nothing to store (it would write the defaults as the user's own configuration).
      if (isSameColumnVisibility(resolveUpdater(updaterOrValue, tableColumnVisibility), tableColumnVisibility)) return;
      handleMRTColumnVisibilityChange(updaterOrValue);
      scheduleColumnSave();
    },
    [hasInitialColumnVisibility, tableColumnVisibility, handleMRTColumnVisibilityChange, scheduleColumnSave]
  );

  const handleSortingChange = useCallback(
    (updaterOrValue: Updater<SortingState>) => {
      // Check if sorting is safe with current editing state - use ref to avoid dependency
      if (!canSortWithEditingRows(editingRowsRef.current)) {
        logger.warn("[TableCompatibility] Sorting blocked due to unsaved changes");
        return;
      }
      handleMRTSortingChange(updaterOrValue);
      scheduleColumnSave();
    },
    [handleMRTSortingChange, scheduleColumnSave]
  );

  const handleExpandedChange = useCallback(
    (newExpanded: Updater<ExpandedState>) => {
      if (groupedColumnId) {
        handleGroupExpandedChange(newExpanded);
        return;
      }
      handleMRTExpandChange({ newExpanded });
    },
    [handleMRTExpandChange, groupedColumnId, handleGroupExpandedChange]
  );

  const handleGetRowCanExpand = useCallback(
    (row: unknown) => {
      return getCurrentRowCanExpand({ row: row as MRT_Row<EntityData>, shouldUseTreeMode });
    },
    [shouldUseTreeMode]
  );

  // Group header rows cannot be selected (classic draws no checkbox on them)
  const isSelectableRow = useCallback((row: MRT_Row<EntityData>) => !isGroupRow(row), []);

  // Grouping actions of the column actions menu
  const groupingMenuActions = useMemo(
    () =>
      isGroupingAvailable
        ? { groupedColumnId, getGroupByLabel, getUngroupLabel, onGroupBy: groupBy, onUngroup: ungroup }
        : undefined,
    [isGroupingAvailable, groupedColumnId, getGroupByLabel, getUngroupLabel, groupBy, ungroup]
  );

  // Column actions ("3 dots") menu: MRT's items plus the summary (as in the header context menu) and grouping actions
  const renderColumnActionsMenuItems = useCallback(
    (args: ColumnActionsMenuArgs) =>
      buildColumnActionsMenuItems(args, {
        activeSummary: summaryState,
        onSetSummary: handleSetSummary,
        onRemoveSummary: handleRemoveSummary,
        grouping: groupingMenuActions,
      }),
    [summaryState, handleSetSummary, handleRemoveSummary, groupingMenuActions]
  );

  // Memoize the expanded state to avoid creating new empty objects
  const expandedState = useMemo(() => {
    if (shouldUseTreeMode) return expanded;
    if (groupedColumnId) return groupExpanded;
    return {};
  }, [shouldUseTreeMode, expanded, groupedColumnId, groupExpanded]);

  // Memoize the entire state object to prevent unnecessary re-renders
  const tableState = useMemo(
    () => ({
      columnFilters: tableColumnFilters,
      columnVisibility: tableColumnVisibility,
      sorting: tableColumnSorting,
      columnOrder: tableColumnOrder,
      columnSizing,
      columnPinning,
      grouping: activeGrouping,
      expanded: expandedState,
      showColumnFilters: true,
      showProgressBars: loading,
      isLoading: loading,
    }),
    [
      tableColumnFilters,
      tableColumnVisibility,
      tableColumnSorting,
      tableColumnOrder,
      columnSizing,
      columnPinning,
      activeGrouping,
      expandedState,
      loading,
    ]
  );

  // Memoize initialState to avoid creating new objects
  const initialState = useMemo(
    () => ({
      density: "compact" as const,
      rowSelection: urlBasedRowSelection,
    }),
    [urlBasedRowSelection]
  );

  // Memoize muiTableBodyCellProps callback
  const muiTableBodyCellProps = useCallback(
    (props: { column: MRT_Column<EntityData>; row: MRT_Row<EntityData>; cell: MRT_Cell<EntityData> }) => {
      const currentValue = props.cell.getValue();
      const currentTitle = getCellTitle(currentValue);
      return {
        sx: getMUITableBodyCellProps({
          shouldUseTreeMode,
          sx,
          columns,
          column: props.column,
          row: props.row,
        }),
        onContextMenu: (event: React.MouseEvent<HTMLTableCellElement>) => {
          if (isGroupRow(props.row)) return;
          handleCellContextMenu(event, props.cell, props.row);
        },
        title: currentTitle,
      };
    },
    [shouldUseTreeMode, sx, columns, handleCellContextMenu]
  );

  // Memoize muiTableBodyProps
  const muiTableBodyProps = useMemo(() => ({ sx: sx.tableBody }), [sx.tableBody]);

  // Memoize displayColumnDefOptions
  const displayColumnDefOptions = useMemo(() => getDisplayColumnDefOptions({ shouldUseTreeMode }), [shouldUseTreeMode]);

  const tableLocalization = useTableLocalization();
  const table = useMaterialReactTable<EntityData>({
    muiTablePaperProps,
    muiTableHeadCellProps: muiTableHeadCellPropsWithContextMenu,
    muiTableBodyCellProps,
    defaultColumn: {
      minSize: 60,
    },
    displayColumnDefOptions,
    muiTableBodyProps,
    layoutMode: "semantic",
    enableGlobalFilter: false,
    columns,
    data: effectiveRecords,
    enableRowSelection: isSelectableRow,
    enableMultiRowSelection: true,
    muiSelectAllCheckboxProps,
    positionToolbarAlertBanner: "none",
    localization: tableLocalization,
    muiTableBodyRowProps: rowProps,
    muiTableContainerProps,
    enablePagination: false,
    enableStickyHeader: true,
    enableStickyFooter: false,
    enableColumnVirtualization: true,
    enableRowVirtualization: canUseVirtualScrollingWithEditing(editingRows, effectiveRecords.length),
    // MRT 2 exposes the row virtualizer only through this ref (the table instance has no `rowVirtualizer`)
    rowVirtualizerInstanceRef,
    // Data cells re-render only when their cell changes, so a selection change repaints the rows, not
    // every cell in them. Inline editing (our own state, not MRT's) and tree expansion change what a
    // cell shows without changing the cell, so cells are not memoized while either is in use.
    memoMode: editingRowsCount === 0 && !shouldUseTreeMode ? "cells" : undefined,
    enableTopToolbar: true,
    renderTopToolbar: ({ table: mrtTable }) =>
      renderGridTopToolbar({
        mrtTable,
        displayRecords,
        hasMoreRecords,
        t,
        baseColumns,
        tab,
        footerSlot,
        titleSuffixSlot,
        toolbarExtrasSlot,
        isGridVisible,
        loading,
        tableColumnFilters,
        handleDateTextFilterChange,
      }),
    enableBottomToolbar: false,
    enableExpanding: shouldUseTreeMode,
    enableGrouping: isGroupingAvailable,
    groupedColumnMode: "reorder",
    enableExpandAll: false,
    // Without a pagination row model, TanStack only inserts the sub rows of expanded groups when
    // expanded rows are "paginated"; the tree builds its own flat rows, so it keeps the previous value
    paginateExpandedRows: Boolean(groupedColumnId),
    getRowCanExpand: handleGetRowCanExpand,
    initialState,
    renderDetailPanel: undefined,
    onExpandedChange: handleExpandedChange,
    state: tableState,
    onColumnFiltersChange: handleColumnFiltersChange,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    onSortingChange: handleSortingChange,
    onColumnOrderChange: handleColumnOrderChange,
    onColumnSizingChange: handleColumnSizingChange,
    onColumnPinningChange: handleColumnPinningChange,
    getRowId,
    enableColumnFilters: !areFiltersDisabled,
    enableSorting: true,
    enableColumnResizing: true,
    enableColumnActions: true,
    renderColumnActionsMenuItems,
    manualFiltering: true,
    manualSorting: true,
    enableColumnOrdering: true,
    enableColumnPinning: true,
    renderEmptyRowsFallback,
    enableTableFooter: false,
    // @ts-ignore
    autoResetRowSelection: false,
  });

  // Use ref for table to prevent infinite loop of registrations
  const tableRef = useRef(table);
  tableRef.current = table;

  /**
   * Keeps the row at `index` in view on every keyboard step: no movement while it is visible, otherwise
   * the least scroll that shows it below the sticky header. A row the virtualizer has not rendered (a jump
   * far away) is first brought near with the virtualizer, then aligned on the next frame.
   */
  const keepRowInView = useCallback((index: number) => {
    const container = tableContainerRef.current;
    if (!container) return;
    const findRow = () => container.querySelector<HTMLElement>(`tbody tr[data-index="${index}"]`);
    try {
      const row = findRow();
      if (row) {
        scrollRowIntoContainer(container, row);
        return;
      }
      rowVirtualizerInstanceRef.current?.scrollToIndex(index, { align: "center" });
      requestAnimationFrame(() => {
        const rendered = findRow();
        if (rendered) scrollRowIntoContainer(container, rendered);
      });
    } catch (error) {
      logger.error(`[TableScroll] Error scrolling to keyboard-selected record: ${error}`);
    }
  }, []);

  const { handleArrowUp, handleArrowDown, isKeyboardNavigationSource } = useRowKeyboardNavigation({
    table,
    effectiveRecords,
    containerRef: tableContainerRef,
    editingRowsCount,
    onStep: keepRowInView,
  });

  // After keyboard navigation settles: a no-op when every step already kept the row in view, a safety net
  // otherwise (e.g. the records changed while the keys were held).
  const handleStableKeyboardSelection = useCallback(
    (recordId: string) => {
      const index = effectiveRecords.findIndex((r) => String(r.id) === recordId);
      if (index >= 0) keepRowInView(index);
    },
    [effectiveRecords, keepRowInView]
  );

  // The corner cell of the grid shows how many rows are selected (instead of the funnel), like Classic.
  const rowSelectionState = table.getState().rowSelection;
  const selectedRowsCount = useMemo(() => Object.values(rowSelectionState).filter(Boolean).length, [rowSelectionState]);
  useEffect(() => {
    const paper = table.refs?.tablePaperRef?.current;
    if (!paper) return;
    paper.dataset.selectedCount = String(selectedRowsCount);
    paper.style.setProperty("--ui-selected-count", `"${selectedRowsCount}"`);
  }, [table, selectedRowsCount]);

  useTableSelection(tab, effectiveRecords, table.getState().rowSelection, handleTableSelectionChange, {
    isKeyboardNavigationSource,
    onStableSelection: handleStableKeyboardSelection,
    isTableVisible: isVisible,
  });

  const handleEnter = useCallback(
    (_event: KeyboardEvent) => {
      if (!tableContainerRef.current?.contains(document.activeElement)) return;
      const currentSelection = tableRef.current.getState().rowSelection;
      const selectedIds = Object.keys(currentSelection).filter((id) => currentSelection[id]);
      if (selectedIds.length !== 1) return;
      const recordId = selectedIds[0];
      const record = effectiveRecords.find((r) => String(r.id) === recordId);
      if (!record) return;

      openRecordInFormView(record, tableRef.current);
    },
    [effectiveRecords, tableContainerRef, openRecordInFormView]
  );

  const handleTreeArrowRight = useCallback(
    (_event: KeyboardEvent) => {
      if (!shouldUseTreeMode || !tableRef.current) return;
      const currentSelection = tableRef.current.getState().rowSelection;
      const selectedIds = Object.keys(currentSelection).filter((id) => currentSelection[id]);
      if (selectedIds.length !== 1) return;
      const row = tableRef.current.getRow(selectedIds[0]);
      if (row?.getCanExpand() && !row.getIsExpanded()) {
        row.toggleExpanded();
      }
    },
    [shouldUseTreeMode]
  );

  const handleTreeArrowLeft = useCallback(
    (_event: KeyboardEvent) => {
      if (!shouldUseTreeMode || !tableRef.current) return;
      const currentSelection = tableRef.current.getState().rowSelection;
      const selectedIds = Object.keys(currentSelection).filter((id) => currentSelection[id]);
      if (selectedIds.length !== 1) return;
      const rowId = selectedIds[0];
      const row = tableRef.current.getRow(rowId);
      if (row?.getIsExpanded()) {
        row.toggleExpanded();
      } else {
        const record = effectiveRecords.find((r) => String(r.id) === rowId);
        const parentId = record?.__treeParentId ? String(record.__treeParentId) : null;
        if (parentId) {
          tableRef.current.setRowSelection({ [parentId]: true });
        }
      }
    },
    [shouldUseTreeMode, effectiveRecords]
  );

  // The shortcuts read the focus in GridShortcuts, so moving the focus does not re-render the grid.
  const shortcuts: ShortcutMap = {
    Enter: { handler: handleEnter },
    ArrowUp: { handler: handleArrowUp },
    ArrowDown: { handler: handleArrowDown },
    ...(shouldUseTreeMode
      ? {
          ArrowRight: { handler: handleTreeArrowRight },
          ArrowLeft: { handler: handleTreeArrowLeft },
        }
      : {}),
  };
  const gridShortcuts = {
    containerRef: tableContainerRef,
    tableRef,
    canAddRow: !parentTab || Boolean(parentRecord),
    onNewRow: handleInsertRow,
    onEditRow: handleEditRow,
    onOpenInForm: openRecordInFormView,
  };

  // When the grid becomes visible again after leaving form view, DOM focus is
  // on <body>. The row-click handler (line ~2594) focuses the table container,
  // but nothing does so on mode transition, so ArrowUp/ArrowDown wouldn't fire
  // until the user clicked a row (event.target === body fails the container
  // containment guard in useRowKeyboardNavigation). Re-focus the container on
  // isVisible: false → true to enable keyboard nav without a click.
  //
  // The 100ms delay is load-bearing: an ancestor briefly retains
  // `visibility: hidden` after React commits the className change, and
  // `.focus()` is a silent no-op while any ancestor has visibility:hidden.
  // Neither a microtask nor a single rAF is late enough; setTimeout(100) is.
  //
  // Skipped when the grid is not the primary view: in split view the form pane
  // is on screen next to the grid, and stealing DOM focus would pull the caret
  // out of the field the user is editing on every restore from maximized form.
  const previousIsVisibleRef = useRef(isVisible);
  useEffect(() => {
    const prev = previousIsVisibleRef.current;
    previousIsVisibleRef.current = isVisible;
    if (prev || !isVisible || !isPrimaryView) return;
    const timeoutId = setTimeout(() => {
      tableContainerRef.current?.focus({ preventScroll: true });
    }, 100);
    return () => clearTimeout(timeoutId);
  }, [isVisible, isPrimaryView]);

  // Initialize keyboard navigation manager - use a ref to avoid dependency issues
  const keyboardManagerRef = useRef<KeyboardNavigationManager | null>(null);
  // The manager is created once: it calls the current save/cancel through these refs, not the ones
  // of the first render (which saved with stale records and columns).
  const handleSaveRowRef = useRef(handleSaveRow);
  handleSaveRowRef.current = handleSaveRow;
  const handleCancelRowRef = useRef(handleCancelRow);
  handleCancelRowRef.current = handleCancelRow;

  useEffect(() => {
    if (!keyboardManagerRef.current && table) {
      const manager = createKeyboardNavigationManager({
        onSaveRow: (rowId) => handleSaveRowRef.current(rowId),
        onCancelRow: (rowId) => handleCancelRowRef.current(rowId),
        isRowEditing: editingRowUtils.isRowEditing,
        getEditingRowIds: editingRowUtils.getEditingRowIds,
        table: table,
      });
      keyboardManagerRef.current = manager;
      setKeyboardNavigationManager(manager);
    }
  }, [table]); // Only depend on table

  // Cleanup keyboard navigation manager on unmount
  useEffect(() => {
    return () => {
      if (keyboardManagerRef.current) {
        keyboardManagerRef.current.destroy();
        keyboardManagerRef.current = null;
      }
    };
  }, []);

  // Handle auto-scroll to selected record with virtualization support
  useLayoutEffect(() => {
    if (!windowId || windowId !== tab.window || !displayRecords || !windowIdentifier) {
      return;
    }
    // While hidden behind the form the grid's rows are not rendered (useFrozenWhileHidden), so a scroll
    // now would be clamped to an empty container. Wait until the grid is shown again.
    if (!isVisible) {
      return;
    }

    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (!urlSelectedId) {
      return;
    }

    const scrollToIndex = (index: number) => {
      if (!tableContainerRef.current) return;

      try {
        // Use the virtualizer to scroll to the index - this handles variable row heights and prevents drift
        const virtualizer = rowVirtualizerInstanceRef.current;
        if (virtualizer) {
          virtualizer.scrollToIndex(index, { align: "center", behavior: "smooth" });
        } else {
          // Fallback for when virtualizer is not ready (should be rare)
          const containerElement = tableContainerRef.current;
          const estimatedRowHeight = 40; // Approximate row height
          const headerHeight = 75; // Approximate header height
          const scrollTop = Math.max(0, index * estimatedRowHeight - containerElement.clientHeight / 2 + headerHeight);

          // Keeps the scroll restore that runs when the grid is shown again from undoing this scroll
          savedScrollTop.current = scrollTop;
          containerElement.scrollTo({
            top: scrollTop,
            behavior: "smooth",
          });
        }
      } catch (error) {
        logger.error(`[TableScroll] Error scrolling to selected record: ${error}`);
      }
    };

    // Always mark as scrolled after first attempt, regardless of whether scroll was needed
    if (!hasScrolledToSelection.current && displayRecords.length > 0) {
      hasScrolledToSelection.current = true;

      // Find the index of the selected record in the display records
      const selectedIndex = displayRecords.findIndex((record: EntityData) => String(record.id) === urlSelectedId);

      if (selectedIndex >= 0) {
        scrollToIndex(selectedIndex);
      }
    }
  }, [windowId, windowIdentifier, getSelectedRecord, tab.id, tab.window, displayRecords, table, isVisible]);

  // Ensure URL selection is maintained when table data changes
  // Sync URL selection to table state
  useEffect(() => {
    if (!windowId || windowId !== tab.window || !records || !windowIdentifier) {
      return;
    }

    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (!urlSelectedId) {
      return;
    }

    // Check if URL selection is still valid with current data
    const recordExists = records.some((record: EntityData) => String(record.id) === urlSelectedId);
    const currentSelection = table.getState().rowSelection;
    const isCurrentlySelected = currentSelection[urlSelectedId];

    if (recordExists && !isCurrentlySelected) {
      // Record exists but is not selected - restore URL selection visually
      table.setRowSelection({ [urlSelectedId]: true });
    }
    // We intentionally DO NOT clear the selection if the record doesn't exist in the current data.
    // This allows the selection to persist when filters change or pagination occurs,
    // ensuring that if the record reappears (or if we are just viewing other data),
    // the logical selection remains intact.
  }, [windowId, windowIdentifier, getSelectedRecord, tab.id, tab.window, records, graph, getTabFormState]);

  // Handle browser navigation and direct link access
  // NOTE: Disabled for tabs with children - their selection is handled atomically
  // by setSelectedRecordAndClearChildren in useTableSelection
  useEffect(() => {
    if (!windowId || windowId !== tab.window || !records || !windowIdentifier) {
      return;
    }

    // Skip URLNavigation for tabs with children to prevent race conditions
    // Their selection is already handled atomically by useTableSelection
    const children = graph.getChildren(tab);
    if (children && children.length > 0) {
      return;
    }

    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (!urlSelectedId) {
      return;
    }

    const currentSelection = table.getState().rowSelection;
    const recordExists = records.some((record: EntityData) => String(record.id) === urlSelectedId);

    if (recordExists) {
      const isCurrentlySelected = currentSelection[urlSelectedId];

      if (!isCurrentlySelected) {
        // Add a small delay to avoid applying stale URL selections during transitions
        const timeoutId = setTimeout(() => {
          // Re-check if this is still the correct selection after the delay
          const latestUrlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
          if (latestUrlSelectedId === urlSelectedId) {
            table.setRowSelection({ [urlSelectedId]: true });
          }
        }, 100);

        return () => clearTimeout(timeoutId);
      }
    }
  }, [windowId, windowIdentifier, getSelectedRecord, tab.id, tab.window, records, graph]);

  // Sync records to graph for cache optimization
  useEffect(() => {
    if (!isEmptyArray(records)) {
      graph.setRecords(tab, records);
    }
  }, [records, graph, tab]);

  /** Restore selection from URL on mount */
  useEffect(() => {
    if (!windowId || windowId !== tab.window || !records || hasRestoredSelection.current || !windowIdentifier) {
      return;
    }

    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (!urlSelectedId) {
      return;
    }

    // Check if record exists and restore visual selection if needed
    const recordExists = records.some((record: EntityData) => String(record.id) === urlSelectedId);
    const currentSelection = table.getState().rowSelection;
    const isCurrentlySelected = currentSelection[urlSelectedId];

    if (recordExists && !isCurrentlySelected) {
      table.setRowSelection({ [urlSelectedId]: true });
      hasRestoredSelection.current = true;
    }
  }, [windowId, windowIdentifier, tab.window, records, getSelectedRecord, tab.id]);

  /**
   * Reset hasRestoredSelection when the target selected record ID changes.
   * This unblocks the selection restoration effect when a new record is set
   * (e.g., after cloning a record and navigating to the clone).
   */
  useEffect(() => {
    if (!windowIdentifier) return;
    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (urlSelectedId !== prevRestorationId.current) {
      prevRestorationId.current = urlSelectedId;
      hasRestoredSelection.current = false;
    }
  }, [windowIdentifier, getSelectedRecord, tab.id]);

  /**
   * When the table becomes visible again (user navigates back from form/clone view),
   * check if the currently selected record exists in the loaded records.
   * If not, trigger a refetch so the cloned record appears in the grid.
   */
  useEffect(() => {
    const becameVisible = !wasVisibleRef.current && isVisible;
    wasVisibleRef.current = isVisible;

    if (!becameVisible) return;

    if (!windowIdentifier) return;

    const urlSelectedId = getSelectedRecord(windowIdentifier, tab.id);
    if (!urlSelectedId) return;

    const recordExists = records?.some((r: EntityData) => String(r.id) === urlSelectedId);
    if (!recordExists) {
      refetch();
    }
  }, [isVisible, windowIdentifier, getSelectedRecord, tab.id, records, refetch]);

  useEffect(() => {
    const handleGraphClear = (eventTab: typeof tab) => {
      if (eventTab.id === tabId) {
        table.setRowSelection({});
      }
    };

    graph.addListener("unselected", handleGraphClear);
    graph.addListener("unselectedMultiple", handleGraphClear);

    return () => {
      graph.removeListener("unselected", handleGraphClear);
      graph.removeListener("unselectedMultiple", handleGraphClear);
    };
  }, [graph, tabId, tab.id]);

  // Clear editing state and performance optimizations when records change or component unmounts
  useEffect(() => {
    return () => {
      // Clear all editing state on unmount
      editingRowUtils.clearAllEditingRows();
      // Clear optimistic records on unmount
      setOptimisticRecords([]);
      // Clear memory manager cache
      memoryManager.clear();
    };
  }, [editingRowUtils, memoryManager]);

  // Reset optimistic records when base display records change significantly
  useEffect(() => {
    // If we have optimistic records but the base records have changed significantly,
    // we should reset to avoid inconsistencies
    // Use a callback to get current optimistic records state to avoid dependency loop
    setOptimisticRecords((currentOptimistic) => {
      if (currentOptimistic.length === 0 || displayRecords.length === 0) {
        return currentOptimistic;
      }

      const baseRecordIds = new Set(displayRecords.map((record: EntityData) => String(record.id)));
      const optimisticRecordIds = new Set(currentOptimistic.map((record) => String(record.id)));

      // Check if there are significant differences (excluding new rows)
      const nonNewOptimisticIds = Array.from(optimisticRecordIds).filter((id) => !id.startsWith("new_"));
      const hasSignificantDifferences = nonNewOptimisticIds.some((id) => !baseRecordIds.has(id));

      if (hasSignificantDifferences) {
        return [];
      }

      return currentOptimistic;
    });
  }, [displayRecords]);

  // Clear editing state for rows that no longer exist in the data
  useEffect(() => {
    const currentEditingRowIds = editingRowUtils.getEditingRowIds();
    const existingRowIds = new Set(records?.map((record: EntityData) => String(record.id)) || []);

    for (const editingRowId of currentEditingRowIds) {
      // Skip new rows (they won't exist in records yet)
      if (editingRowId.startsWith("new_")) continue;

      if (!existingRowIds.has(editingRowId)) {
        editingRowUtils.removeEditingRow(editingRowId);
      }
    }
  }, [records, editingRowUtils]);

  // Add keyboard support for canceling edits with Escape key
  useEffect(() => {
    const handleKeyDown = async (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        const editingRowIds = editingRowUtils.getEditingRowIds();
        // Only an Escape inside this grid that nothing else handled cancels its edit: closing a dropdown or
        // a dialog, or an editor that already cancelled (it prevents the default), must not cancel it again,
        // and other grids on screen are not affected.
        const isOwnEscape =
          !event.defaultPrevented && Boolean(tableContainerRef.current?.contains(event.target as Node));

        if (editingRowIds.length > 0) {
          if (!isOwnEscape) return;
          const rowId = editingRowIds[0];
          await handleCancelRow(rowId);
        } else if (table.getState().isFullScreen) {
          table.setIsFullScreen(false);
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [editingRowUtils, handleCancelRow, table]);

  // The toolbar enables Export only for a grid with rows (classic `getTotalRows() === 0`).
  useEffect(() => {
    setRecordCount(tabId, loading ? undefined : records.length);
    return () => setRecordCount(tabId, undefined);
  }, [tabId, loading, records.length, setRecordCount]);

  useEffect(() => {
    if (removeRecordLocally) {
      registerDatasource(tabId, removeRecordLocally);
    }

    registerRefetchFunction(tabId, refetch);

    // Register records getter for navigation
    registerRecordsGetter(tabId, () => records);

    // Register hasMoreRecords getter
    registerHasMoreRecordsGetter(tabId, () => hasMoreRecords);

    // Register fetchMore function
    if (fetchMore) {
      registerFetchMore(tabId, fetchMore);
    }

    // Register in-place record update functions for FormView save integration
    registerUpdateRecord(tabId, updateRecordLocally);
    registerAddRecord(tabId, addRecordLocally);

    return () => {
      unregisterDatasource(tabId);
    };
  }, [
    tabId,
    removeRecordLocally,
    registerDatasource,
    unregisterDatasource,
    registerRefetchFunction,
    registerRecordsGetter,
    registerHasMoreRecordsGetter,
    registerFetchMore,
    registerUpdateRecord,
    registerAddRecord,
    updateRecordLocally,
    addRecordLocally,
    refetch,
    records,
    hasMoreRecords,
    fetchMore,
  ]);

  /**
   * Re-highlights a row after the user backed out of a selection change, e.g. cancelling
   * the split-view unsaved-changes prompt. Writing MRT's selection is what the store→grid
   * sync effects cannot do on their own, and it feeds the store back through
   * useTableSelection.
   */
  const handleRestoreSelection = useCallback((recordId: string) => {
    tableRef.current.setRowSelection({ [recordId]: true });
  }, []);

  // The grid never registers `save`: the no-op default already covers grid-only
  // mode, and registering one here used to clobber the form's real save.
  useEffect(() => {
    if (!isVisible) return;
    registerActions(
      {
        refresh: refetch,
        filter: toggleImplicitFilters,
        columnFilters: toggleColumnsDropdown,
        restoreSelection: handleRestoreSelection,
      },
      TOOLBAR_ACTION_OWNERS.GRID
    );
    return () => unregisterActions(TOOLBAR_ACTION_OWNERS.GRID);
  }, [
    refetch,
    registerActions,
    unregisterActions,
    toggleImplicitFilters,
    toggleColumnsDropdown,
    handleRestoreSelection,
    isVisible,
  ]);

  // The CSV export belongs to the tab whichever pane is visible (the GRID bucket is cleared while
  // the form is shown), but only the grid knows the query its records come from, so it registers
  // the export under the TAB owner and the file always holds what the grid shows.
  useEffect(() => {
    registerActions({ exportCSV }, TOOLBAR_ACTION_OWNERS.TAB);
  }, [registerActions, exportCSV]);

  // Register table's refetch function with TabRefreshContext
  // This allows triggering table refresh after save operations in FormView
  useEffect(() => {
    registerRefresh(tab.tabLevel, REFRESH_TYPES.TABLE, refetch);
  }, [tab.tabLevel, registerRefresh, refetch]);

  // Register attachment action for toolbar to handle interactions from TableView
  useEffect(() => {
    logger.info("[Table] Attachment action effect triggered", { isVisible, hasRegisterFn: !!registerAttachmentAction });

    // Only register the attachment action when the table is visible
    if (registerAttachmentAction && isVisible) {
      logger.info("[Table] Registering attachment action");
      registerAttachmentAction(() => {
        logger.info("[Table] Attachment action triggered");
        const currentSelection = table.getState().rowSelection;
        const selectedIds = Object.keys(currentSelection);

        if (selectedIds.length === 1) {
          const recordId = selectedIds[0];
          logger.info("[Table] Navigating to FormView with recordId:", recordId);
          setShouldOpenAttachmentModal(true);
          setRecordId(recordId);
        } else if (selectedIds.length === 0) {
          showErrorModal(t("status.selectRecordError"));
        } else {
          showErrorModal(t("status.selectSingleRecordError"));
        }
      });
    }

    return () => {
      // Clean up the attachment action when table becomes invisible or unmounts
      logger.info("[Table] Cleanup attachment action", { isVisible });
      if (registerAttachmentAction && isVisible) {
        registerAttachmentAction(undefined);
      }
    };
  }, [registerAttachmentAction, table, setShouldOpenAttachmentModal, setRecordId, showErrorModal, t, isVisible]);

  // Apply pending selection after data refresh
  useEffect(() => {
    if (pendingSelectionId && table && !loading && !isUploading) {
      // Small timeout to ensure data is fully loaded in MRT
      const timer = setTimeout(() => {
        table.setRowSelection({ [pendingSelectionId]: true });
        setPendingSelectionId(null);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [pendingSelectionId, table, loading, isUploading]);

  // A settled load that yielded exactly one record selects it — classic's OBViewGrid.dataArrived
  // single-record branch. Declared last of the selection effects so any earlier branch (deep link,
  // SR auto-open, new-record mode) has already written its own decision for this render.
  // Writing MRT's rowSelection is all that is needed: useTableSelection propagates it to the window
  // store, the selection graph, the server session and the child tabs, exactly as a row click does.
  useEffect(() => {
    if (!windowIdentifier) return;

    const decision = getSingleRecordAutoSelectDecision({
      loading,
      isVisible: isVisible ?? true,
      isTabCollapsed,
      records,
      hasMoreRecords,
      storedSelectedId: getSelectedRecord(windowIdentifier, tab.id),
      srAutoOpens: getSrAutoOpenDecision({ uIPattern, tab, loading, displayRecords, parentTab, parentRecord }).open,
      isNewRecordMode: getTabFormState(windowIdentifier, tab.id)?.formMode === FORM_MODES.NEW,
      hasEditingRows: editingRowsCount > 0,
      lastAutoSelectedId: autoSelectedSingleRecordRef.current,
    });

    if (!decision.select) {
      if (records.length !== 1) autoSelectedSingleRecordRef.current = undefined;
      return;
    }

    autoSelectedSingleRecordRef.current = decision.recordId;
    table.setRowSelection({ [decision.recordId]: true });
  }, [
    windowIdentifier,
    tab,
    loading,
    isVisible,
    isTabCollapsed,
    records,
    hasMoreRecords,
    displayRecords,
    parentTab,
    parentRecord,
    uIPattern,
    editingRowsCount,
    getSelectedRecord,
    getTabFormState,
    table,
  ]);

  // Hidden behind the form, or with its whole window hidden, the grid skips re-renders that change
  // nothing it shows (cells, date formatting, row measurement); its rows and selection still update
  // while hidden. Without the window check, a window that stops being the active one would re-render
  // its whole body on every tab switch.
  const isWindowActive = useIsCurrentWindowActive();
  const isActiveTab = useIsActiveTab();
  // A grid shown again is not rendered anew unless something it shows changed: rendering it rebuilds its
  // header, and showing a tab would then redraw the whole grid.
  // A collapsed tab is display:none too: nothing of its grid is on screen
  const tableElement = useFrozenWhileHidden(
    isVisible && isWindowActive && isActiveTab && !isTabCollapsed,
    <MaterialReactTable table={table} data-testid="MaterialReactTable__8ca888" />,
    [effectiveRecords, table.getState().rowSelection, tableState, columns],
    true
  );

  if (error) {
    return <TableErrorDisplay error={error} onRetry={refetch} data-testid="TableErrorDisplay__8ca888" />;
  }

  if (parentTab && !parentRecord) {
    return (
      <div className="h-full flex items-center justify-center text-gray-500">
        <div className="text-center">
          <div className="text-lg mb-2">{t("errors.selectionError.title")}</div>
          <div className="text-sm">{t("errors.selectionError.description")}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`h-full overflow-hidden rounded-tl-xl transition-opacity flex flex-col ${
        loading ? "opacity-60 cursor-progress cursor-to-children" : "opacity-100"
      }`}
      onClick={onFocusAcquire}>
      {/* Outside the frozen grid element: it must unmount when the window stops being the active one,
          or the counters of every open window pile up in the shared title bar. */}
      <TitleRecordCount
        slot={titleCountSlot}
        isGridVisible={isGridVisible}
        isLoading={loading}
        count={displayRecords.length}
        hasMoreRecords={hasMoreRecords}
        t={t}
        data-testid="TitleRecordCount__8ca888"
      />
      <GridShortcuts
        shortcuts={shortcuts}
        gridShortcuts={gridShortcuts}
        isGridVisible={isVisible}
        hasEditingRows={editingRowsCount > 0}
        focusRegionId={focusRegionId}
        isFocused={isFocused}
        data-testid="GridShortcuts__8ca888"
      />
      <GridFilterMessage
        tab={tab}
        windowIdentifier={windowIdentifier}
        isGridVisible={isVisible}
        isImplicitFilterApplied={isImplicitFilterApplied}
        hasIdFilter={hasGridIdFilter}
        hasParentSelection={!parentTab || Boolean(parentRecord)}
        data-testid="GridFilterMessage__8ca888"
      />
      <div className="flex-1 min-h-0" onContextMenu={handleTableBodyContextMenu}>
        {tableElement}
      </div>
      <SummaryRow
        table={table}
        summaryState={summaryState}
        summaryResult={summaryResult}
        isSummaryLoading={isSummaryLoading}
        tableContainerRef={tableContainerRef as React.RefObject<HTMLDivElement>}
        data-testid="SummaryRow__8ca888"
      />
      <ColumnVisibilityMenu
        anchorEl={columnMenuAnchor}
        onClose={handleCloseColumnMenu}
        table={table}
        data-testid="ColumnVisibilityMenu__8ca888"
      />
      <CellContextMenu
        anchorEl={contextMenu.anchorEl}
        onClose={handleCloseContextMenu}
        cell={contextMenu.cell}
        row={contextMenu.row}
        onFilterByValue={handleFilterByValue}
        columns={baseColumns}
        onEditRow={handleContextMenuEditRow}
        onInsertRow={handleContextMenuInsertRow}
        onNewRecord={handleContextMenuNewRecord}
        canEdit={!isRecordEditionBlocked(uIPattern)}
        isRowEditing={contextMenu.row ? editingRowUtils.isRowEditing(String(contextMenu.row.original.id)) : false}
        areFiltersDisabled={areFiltersDisabled}
        data-testid="CellContextMenu__8ca888"
      />
      <ConfirmationDialog state={confirmationState} data-testid="ConfirmationDialog__8ca888" />
      <HeaderContextMenu
        anchorEl={headerContextMenuAnchor}
        onClose={handleCloseHeaderContextMenu}
        column={headerContextMenuColumn}
        onSetSummary={handleSetSummary}
        onRemoveSummary={handleRemoveSummary}
        activeSummary={summaryState}
        data-testid="HeaderContextMenu__8ca888"
      />
      <AddAttachmentModal
        open={dropUploadState.isOpen}
        onClose={() =>
          setDropUploadState({
            isOpen: false,
            file: null,
            recordId: null,
            recordIdentifier: undefined,
          })
        }
        onUpload={handleTableUpload}
        initialFile={dropUploadState.file}
        isLoading={isUploading}
        recordIdentifier={dropUploadState.recordIdentifier}
        data-testid="AddAttachmentModal__8ca888"
      />
      {/* Visual Overlay for Drop Zone */}
      {dropTargetState && (
        <div
          className="drop-target-overlay"
          style={{
            position: "fixed",
            top: dropTargetState.rect.top,
            left: dropTargetState.rect.left,
            width: dropTargetState.rect.width,
            height: dropTargetState.rect.height,
            pointerEvents: "none", // Ensure drops fall through to the row
            zIndex: 9999,
          }}
        />
      )}
    </div>
  );
};

// Memoized: Tab re-renders several times per form navigation with the same props, and the grid body (MRT
// instance, columns) is expensive even while hidden behind the form. Context and store updates still apply.
export default React.memo(DynamicTable);
