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

/**
 * Proxies that adapt the new-UI react-hook-form / grid state to the
 * SmartClient-style `item` / `form` / `view` / `grid` objects expected by
 * migrated parameter-level hooks (`onParameterChange` / `onGridLoad`).
 *
 * Only the methods that the in-scope migrated scripts actually call are backed
 * by real behaviour; the remaining classic methods are exposed as stubs that
 * throw a traceable "not implemented yet" error, so an unported script fails
 * clearly instead of with a cryptic "undefined is not a function".
 */

import type { GetContextInfo } from "./sourceView";
import type { FieldValues, UseFormReturn, UseFormSetValue } from "react-hook-form";
import type {
  EntityData,
  ListOption,
  ProcessDefinition,
  ProcessParameter,
} from "@workspaceui/api-client/src/api/types";
import { FIELD_REFERENCE_CODES, isNumericReference } from "@/utils/form/constants";
import { updateSelectorValue } from "@/utils/form/selectors/utils";
import { openParameterDialog } from "./parameterDialogStore";
import { parameterLabel } from "./uniqueParameterNames";
import type { DynamicParameter } from "./utils";
import type { SetSelectorValuePayload } from "@/components/ProcessModal/utils/responseActionDispatcher";

// ---------------------------------------------------------------------------
// Dependencies (structural subsets, so tests can pass plain mocks)
// ---------------------------------------------------------------------------

/** Minimal react-hook-form surface the proxies delegate to. */
export interface FormHandle {
  getValues: (name?: string) => unknown;
  setValue: (name: string, value: unknown, options?: { shouldDirty?: boolean; shouldValidate?: boolean }) => void;
  /** The value a field had when the dialog seeded its defaults (backs Classic `item.resetValue()`). */
  getDefaultValue?: (name: string) => unknown;
}

/**
 * Adapts a react-hook-form instance to the structural `FormHandle` the proxies
 * use, confining the key/value casts to a single place. Shared by the
 * onParameterChange hook and the onGridLoad runner.
 */
export function createFormHandle(form: UseFormReturn): FormHandle {
  return {
    getValues: (name?: string) => (name === undefined ? form.getValues() : form.getValues(name as never)),
    setValue: (name, value, options) => form.setValue(name as never, value as never, options),
    getDefaultValue: (name) => (form.formState.defaultValues as Record<string, unknown> | undefined)?.[name],
  };
}

/** A clickable affordance rendered as a real button inside the message bar. */
export interface MessageBarAction {
  label: string;
  onClick: () => void;
}

/** In-modal message banner backing `view.messageBar`. */
export interface MessageBarHandle {
  setMessage: (severity: string, title: string | null, text: string, actions?: MessageBarAction[]) => void;
  hide: () => void;
}

/** Loaded grid rows + current selection backing the `grid` proxy. */
export interface GridState {
  rows: EntityData[];
  selectedRecords: EntityData[];
}

export type ParametersMap = Record<string, ProcessParameter>;

/**
 * Bridge the proxies use to mutate the modal's reactive state. Supplied by the
 * process modal (which owns the parameters / logic-field stores and the form
 * instance); absent in contexts that only read (e.g. plain unit tests), where
 * the corresponding classic methods stay deferred. Keeps the proxies pure
 * adapters with no React / state dependency of their own.
 */
export interface FieldController {
  setRequired: (name: string, required: boolean) => void;
  setDisabled: (name: string, disabled: boolean) => void;
  setDisplayed: (name: string, displayed: boolean) => void;
  /** Reads the current visibility of a parameter (backs `item.isVisible()`). */
  isDisplayed: (name: string) => boolean;
  setTitle: (name: string, title: string) => void;
  setValueMap: (name: string, map: unknown) => void;
  getValueMap: (name: string) => ListOption[];
  addField: (field: DynamicParameter) => void;
  removeField: (target: number | string) => void;
  focusField: (name: string) => void;
  /** Shows or hides a section (a field group) regardless of its fields (Classic `form.getItem('<group>').show()`). */
  setSectionDisplayed?: (groupId: string, displayed: boolean) => void;
  /** Expands or collapses a section (Classic `expandSection()` / `collapseSection()`). */
  setSectionExpanded?: (groupId: string, expanded: boolean) => void;
  /** Whether a section is shown. */
  isSectionDisplayed?: (groupId: string) => boolean;
  /** Asks a selector for its options again, with the current form values (Classic `item.fetchData`). */
  fetchOptions?: (name: string) => Promise<Record<string, unknown>[]> | undefined;
}

/**
 * Client-side action a migrated script assigns to a footer button via
 * `button.action = fn` (Classic SmartClient parity). When assigned, pressing the
 * button runs this closure instead of the standard Pick&Execute submit.
 */
export type FooterButtonAction = () => void;

/** A footer button handle reachable through `view.popupButtons.members`. */
export interface FooterButtonHandle extends Record<string, unknown> {
  _buttonValue: string;
  title: string;
  hide: () => void;
  show: () => void;
  setDisabled: (disabled?: boolean) => void;
  /**
   * Overrides the button's client-side action (Classic `button.action = fn`).
   * Assigning a function makes pressing the button run it instead of submitting
   * to the process's own Java handler; leaving it unset keeps the standard submit.
   */
  action?: FooterButtonAction;
}

/**
 * View-level bridge the modal supplies so the `view` action methods and footer
 * chrome become live. Mirrors `FieldController`: absent in plain tests (and any
 * context that only reads), where the corresponding classic methods stay
 * deferred. Keeps `createViewProxy` a pure adapter with no React dependency.
 */
export interface ViewController {
  refresh: (force?: boolean, keepEditedValues?: boolean) => void;
  fireOnPause: (id: string, fn: () => void, delay: number) => void;
  handleReadOnlyLogic: () => void;
  handleButtonsStatus: () => void;
  getSelection: () => EntityData[];
  selectAllRecords: () => void;
  getFooterButtons: () => FooterButtonHandle[];
  setCancelHidden: (hidden: boolean) => void;
  setCloseHidden: (hidden: boolean) => void;
  /** Current enabled state of the execute/OK button (backs `view.okButton.isEnabled()`). */
  isOkButtonEnabled: () => boolean;
  /** Forces the execute/OK button enabled (backs `view.okButton.enable()`). */
  enableOkButton: () => void;
  /** Launches a nested process modal layered on top of the current one. */
  openProcess: (params: OpenProcessParams) => void;
  /** Closes the dialog without running the process (Classic `view.parentElement.parentElement.closeClick()`). */
  close?: () => void;
}

/** Execute/OK button handle reached through `view.okButton` (classic SmartClient surface). */
export interface OkButtonHandle {
  isEnabled: () => boolean;
  enable: () => void;
}

/**
 * Parameters accepted by `view.openProcess` / `view.standardWindow.openProcess`,
 * matching the classic launch shape. Only `processId` is required; the rest are
 * captured so the nested-modal context can be enriched later without changing
 * this script-facing surface.
 */
export interface OpenProcessParams {
  processId: string;
  windowId?: string;
  windowTitle?: string;
  externalParams?: Record<string, unknown>;
  callerField?: CallerField;
  paramWindow?: unknown;
  /**
   * Values of the launcher, added to the defaults context only (Classic merges
   * `callerField.view.getContextInfo()` there), keyed as Classic does (`dBColumnName`).
   */
  callerContext?: Record<string, unknown>;
}

/** Built-in icon presets for a row-action button. */
export type RowActionIcon = "search" | "add" | "clearRight";

/** Shared icon-preset literals so the proxy and the grid renderer agree on names. */
export const ICON_PRESET = {
  SEARCH: "search",
  ADD: "add",
  CLEAR_RIGHT: "clearRight",
} as const;

/** Context handed to a row-action button click and to the row renderer. */
export interface RowActionContext {
  record: EntityData;
  view: ViewProxy;
  grid: GridProxy;
}

/** One inline icon-button (or a separator) drawn in a grid row. */
export interface RowActionButton {
  icon: RowActionIcon;
  prompt?: string;
  disabled?: boolean;
  /** Runs when the button is clicked. */
  action?: (ctx: RowActionContext) => void;
}

/** Declarative descriptor a row renderer returns for a single row. */
export interface RowActionDescriptor {
  buttons: RowActionButton[];
}

/** Callback registered via `grid.setRowActions`; returns nothing to draw no buttons. */
export type RowActionRenderer = (ctx: RowActionContext) => RowActionDescriptor | null | undefined;

/**
 * Per-grid bridge a single embedded grid (`WindowReferenceGrid`) exposes so the
 * `viewGrid` proxy methods become live. Mirrors `FieldController` /
 * `ViewController`: absent in plain tests (and the read-only `onGridLoad` path),
 * where the corresponding classic methods stay deferred. Keeps the grid proxy a
 * pure adapter with no React dependency. The modal registers one controller per
 * grid parameter and the proxies reach it through a `GridResolver`.
 */
export interface GridController {
  // Selection
  getSelectedRecords: () => EntityData[];
  selectRecord: (index: number) => void;
  deselectRecord: (index: number) => void;
  selectSingleRecord: (record: EntityData) => void;
  deselectAllRecords: () => void;
  userSelectAllRecords: () => void;
  // Row access
  getRows: () => EntityData[];
  getRecord: (index: number) => EntityData | undefined;
  getRecordIndex: (record: EntityData) => number;
  getEditedRecord: (index: number) => EntityData | undefined;
  getTotalRows: () => number;
  /** Whether the grid still has records to load; absent means every record is loaded. */
  hasMoreRecords?: () => boolean;
  /** Asks the grid for its next page of records (they arrive later, through `dataArrived`). */
  loadMore?: () => void;
  /** Replaces the grid's criteria and fetches its records again (Classic `grid.setCriteria`). */
  setCriteria?: (criteria: unknown) => void;
  /** Disables or enables the grid while a script works on it (Classic `grid.disable()` / `grid.enable()`). */
  setDisabled?: (disabled: boolean) => void;
  /** Runs the grid's own behavior of a method a script overrides (Classic `this.Super(name, ...args)`). */
  callDefault?: (name: string, args: unknown[]) => unknown;
  /** Holds or releases the grid's requests (Classic `grid.dataSource = null` / `= grid.dataSourceOrig`). */
  setFetchHeld?: (held: boolean) => void;
  /** Whether the grid's requests are held. */
  isFetchHeld?: () => boolean;
  /** Sets the transform the rows of every delivery go through (Classic `grid.dataProperties.transformData`). */
  setTransformData?: (transform: ((rows: EntityData[]) => EntityData[]) | undefined) => void;
  /** The filter editor's values by field name (Classic `filterEditor.getEditForm().getValues()`). */
  getFilterEditorValues?: () => Record<string, unknown>;
  /** Puts values in the filter editor without applying them (Classic `setFilterEditorCriteria`). */
  setFilterEditorValues?: (values: unknown) => void;
  /** Applies the filter editor's values to the grid (Classic `filterByEditor`). */
  filterByEditor?: () => void;
  // Edit values (overlay merged into the loaded rows)
  setEditValue: (rowIndex: number, colName: string, value: unknown) => void;
  getEditValues: (rowIndex: number) => Record<string, unknown>;
  // Classic callers pass either a row index or a record, and either a column name or a field object.
  getEditedCell: (row: number | EntityData, col: string | Record<string, unknown>) => unknown;
  // Data / lifecycle
  invalidateCache: () => void;
  fetchData: (criteria?: unknown) => void;
  // Criteria
  getCriteria: () => unknown;
  addSelectedIDsToCriteria: (criteria: unknown, preserveSelected?: boolean) => unknown;
  // Column metadata
  getFieldByColumnName: (colName: string) => unknown;
  /** Whether a row has cells a column validator rejected (Classic `grid.rowHasErrors(record)`). */
  rowHasErrors?: (record: EntityData) => boolean;
  // Per-row component plugin (declarative inline buttons)
  setRowActions: (renderer: RowActionRenderer) => void;
  // Lifecycle callbacks (chained: every subscriber is kept and fired)
  onDataArrived: (fn: (rows: EntityData[]) => void) => void;
  onSelectionChanged: (fn: (selection: EntityData[]) => void) => void;
  /** Per-cell edit callback (classic `realPaymentOnChange` family); fired on every cell edit. */
  onRecordChange: (fn: (record: EntityData, changes: Record<string, unknown>) => void) => void;
  /**
   * Per-toggle selection delta (classic `selectionChanged(record, state)` shape). `info.bulk` tells a toggle that is
   * part of a change of several rows (select all, clear all). A row a script selects is notified inside its call.
   */
  onSelectionToggle: (fn: (record: EntityData, state: boolean, info?: { bulk: boolean }) => void) => void;
  // Per-column field hooks (classic AD_FIELD `ONCHANGEFUNCTION` / `EM_OBUIAPP_VALIDATOR`)
  setColumnOnChange: (colName: string, fn: ColumnOnChange) => void;
  setColumnValidator: (colName: string, fn: ColumnValidator) => void;
}

/** Classic per-grid-column onChange (`AD_FIELD.ONCHANGEFUNCTION`): `fn(item, view, form, grid)`. */
export type ColumnOnChange = (item: ItemProxy, view: ViewProxy, form: FormProxy, grid: GridProxy) => void;
/** Classic per-grid-column validator (`AD_FIELD.EM_OBUIAPP_VALIDATOR`): returns `false` to reject. */
export type ColumnValidator = (item: ItemProxy, validator: unknown, value: unknown, record: EntityData) => boolean;

/** Resolves the live `GridController` for a parameter name (undefined when none). */
export type GridResolver = (paramName: string) => GridController | undefined;

/** Identity of the field/button that launched the process (`view.callerField`). */
export interface CallerField extends Record<string, unknown> {
  id?: string;
  name?: string;
  columnId?: string;
  record?: EntityData;
  /** The launcher's view, so a nested script can reach `view.callerField.view`. */
  view?: unknown;
  /**
   * Writes a record into the selector that launched the process (Classic
   * `callerField.setValueFromRecord`), run by the `setSelectorValueFromRecord` response action.
   */
  setValueFromRecord?: (record: NonNullable<SetSelectorValuePayload["record"]>) => void;
}

/**
 * The tab the process was launched from, as the modal reaches it. Scripts see it as Classic's
 * `view.parentWindow.activeView` / `view.parentWindow.view` / `view.processOwnerView` / `view.sourceView`.
 */
export interface LaunchingTab {
  /** The tab metadata and the Classic context of its record (see `buildSourceView`). */
  sourceView: object & { getContextInfo: GetContextInfo };
  /** The records selected in the tab. */
  getSelectedRecords: () => EntityData[];
  /** Reloads the tab: its grid and, when it shows one, its form. */
  refresh: () => void;
  /** Reloads the tabs above the launching tab (Classic `activeView.parentView`). */
  refreshParents: () => void;
  /** Shows a message on the window (Classic `activeView.messageBar.setMessage`). */
  showMessage: (type: string, title: string | null, text: string) => void;
  /**
   * The selected record of the window's root tab, when exactly one is selected (else null): what Classic
   * `parentWindow.views[0].getParentRecord()` returns (see {@link pickAndExecuteView}).
   */
  getRootRecord?: () => Record<string, unknown> | null;
}

/**
 * Pure read-only data the modal already holds, surfaced on the `view`. These
 * need no controller (they are plain values), so they are present on every
 * `view` regardless of who builds it.
 */
export interface ViewData {
  windowId?: string;
  callerField?: CallerField;
  parentWindow?: unknown;
  sourceView?: unknown;
  /** The launching tab with its live actions; when present it backs `sourceView`, `processOwnerView` and `parentWindow`. */
  launchingTab?: LaunchingTab;
  parentRecord?: Record<string, unknown>;
  activeTabId?: string;
  /**
   * Per-modal store for the properties a script assigns on its `view` (e.g.
   * `view.unmatchButton`), shared by every view of the modal as Classic has a
   * single view object (see `withScriptScope`).
   */
  scriptScope?: Record<string, unknown>;
  /**
   * The grid parameters' values (`{ <param>: { _selection, _allRows } }`), added to
   * `getContextInfo()` as Classic does for the process view's grids.
   */
  getGridValues?: () => Record<string, unknown>;
  /**
   * The process definition of the dialog, exposed as `view.processDefinition`: the New UI signature passes it as the
   * first argument of onLoad and onProcess, the Classic one has no such argument.
   */
  processDefinition?: ProcessDefinition;
}

// ---------------------------------------------------------------------------
// Proxy shapes
// ---------------------------------------------------------------------------

/** Underlying widget handle of a form item; `viewGrid` is the embedded grid. */
export interface CanvasProxy extends Record<string, unknown> {
  viewGrid?: GridProxy;
  markForRedraw: () => void;
}

export interface ItemProxy extends Record<string, unknown> {
  name: string;
  /**
   * Id of the process parameter (`OBUIAPP_Parameter_ID`), Classic `field.paramId`: handlers such as
   * `AddPaymentDisplayLogicActionHandler` receive parameters by id. Absent for an unknown item.
   */
  paramId?: string;
  getValue: () => unknown;
  setValue: (value: unknown) => void;
  /**
   * Selects an existing option of a selector, setting its value and displayed
   * label together. Live only when a `FieldController` is injected. New-UI
   * equivalent of classic `setValueProgrammatically`; see `assignLiveItemMethods`.
   */
  setValueProgrammatically?: (value: unknown) => void;
  /**
   * Reads the item's current visibility (Classic `item.isVisible()`). Live only
   * when a `FieldController` is injected; reflects the same display state the
   * rendered field uses. Returns a strict boolean so scripts that forward it to a
   * server payload never serialize `undefined` (which `JSON.stringify` drops).
   */
  isVisible?: () => boolean;
  /** Reads the first option value of the selector's current value map; live with a controller. */
  getFirstOptionValue?: () => unknown;
  /**
   * Relabels the field at runtime (Classic `item.title = …`, from handlers such as
   * `AddPaymentReloadLabelsActionHandler`). Live only when a `FieldController` is injected.
   */
  setTitle?: (title: string) => void;
  /** Live only for grid parameters (when a `GridResolver` is injected). */
  canvas?: CanvasProxy;
}

export interface FormProxy extends Record<string, unknown> {
  getItem: (name: string) => ItemProxy;
  getValues: () => unknown;
  redraw: () => void;
}

/**
 * `grid.data` as classic scripts read the SmartClient ResultSet: the loaded rows (`localData`, `allRows`), how
 * many are loaded (`cachedRows`) and the total (`totalRows`). While the grid still has records to load the total
 * is not known yet, so `totalRows` is one more than `cachedRows`: `cachedRows < totalRows` tells a partial load,
 * as classic Add Payment checks before distributing an amount.
 *
 * It also has the ResultSet reads Classic scripts use: `getLength()` (the total), `get(index)` and
 * `getRange(start, end)`. A range past the loaded rows asks the grid for its next page, as the ResultSet does; the
 * rows not loaded yet are left out (Classic returns a loading marker for them) and arrive later, through
 * `dataArrived`.
 */
export interface GridProxyData {
  localData: EntityData[];
  allRows: EntityData[];
  cachedRows: number;
  totalRows: number;
  getLength: () => number;
  get: (index: number) => EntityData | undefined;
  getRange: (start: number, end: number) => EntityData[];
}

/**
 * Builds `grid.data` over the loaded rows.
 *
 * @param rows      - The loaded rows
 * @param totalRows - The total, or one more than the loaded rows while there are more to load
 * @param loadMore  - Asks for the next page, when the grid can
 */
export function buildGridData(rows: EntityData[], totalRows: number, loadMore?: () => void): GridProxyData {
  return {
    localData: withClassicFind(rows),
    allRows: rows,
    cachedRows: rows.length,
    totalRows,
    getLength: () => totalRows,
    get: (index) => rows[index],
    getRange: (start, end) => {
      if (end > rows.length && rows.length < totalRows) {
        loadMore?.();
      }
      return rows.slice(start, end);
    },
  };
}

/**
 * A copy of the rows whose `find` also takes the Classic `find(property, value)` form (the record whose `property`
 * equals `value`), as SmartClient lists do. A function argument runs the native `find`. The overload is not
 * enumerable, so the rows read, spread and serialize as a plain array.
 *
 * @param rows - The loaded rows
 */
function withClassicFind(rows: EntityData[]): EntityData[] {
  const copy = [...rows];
  Object.defineProperty(copy, "find", {
    value: (predicate: unknown, value?: unknown) =>
      Array.prototype.find.call(
        copy,
        typeof predicate === "function"
          ? (predicate as (row: EntityData) => boolean)
          : (row: EntityData) => (row as Record<string, unknown>)[String(predicate)] === value
      ),
    enumerable: false,
    configurable: true,
  });
  return copy;
}

/**
 * Reads `grid.data` from a grid controller.
 *
 * @param controller - Controller of the grid
 */
export function readGridData(
  controller: Pick<GridController, "getRows" | "getTotalRows" | "hasMoreRecords" | "loadMore">
): GridProxyData {
  const rows = controller.getRows();
  const totalRows = controller.hasMoreRecords?.() ? rows.length + 1 : controller.getTotalRows();
  return buildGridData(rows, totalRows, controller.loadMore);
}

export interface GridProxy extends Record<string, unknown> {
  getData: () => { getLength: () => number };
  getSelectedRecords: () => EntityData[];
  getRecord: (index: number) => EntityData | undefined;
  getRecordIndex: (record: EntityData) => number;
  data: GridProxyData;
  /** Methods below are live only when a `GridController` backs the proxy. */
  getEditedRecord?: (target: number | EntityData) => EntityData | undefined;
  getTotalRows?: () => number;
  selectRecord?: (target: number | EntityData) => void;
  deselectRecord?: (target: number | EntityData) => void;
  selectSingleRecord?: (record: EntityData) => void;
  deselectAllRecords?: () => void;
  userSelectAllRecords?: () => void;
  setEditValue?: (rowIndex: number, colName: string, value: unknown) => void;
  getEditValues?: (rowIndex: number) => Record<string, unknown>;
  getEditedCell?: (row: number | EntityData, col: string | Record<string, unknown>) => unknown;
  invalidateCache?: () => void;
  fetchData?: (criteria?: unknown) => void;
  getCriteria?: () => unknown;
  addSelectedIDsToCriteria?: (criteria: unknown, preserveSelected?: boolean) => unknown;
  getFieldByColumnName?: (colName: string) => unknown;
  /** Registers a per-row renderer; `setRecordComponent` is a classic-vocabulary alias. */
  setRowActions?: (renderer: RowActionRenderer) => void;
  setRecordComponent?: (renderer: RowActionRenderer) => void;
  /** Registers a per-cell edit subscriber; live only when a `GridController` backs the proxy. */
  onRecordChange?: (fn: (record: EntityData, changes: Record<string, unknown>) => void) => void;
  /** Registers a per-toggle selection-delta subscriber; live only with a controller. */
  onSelectionToggle?: (fn: (record: EntityData, state: boolean, info?: { bulk: boolean }) => void) => void;
  /** Registers a per-column onChange / validator (classic AD_FIELD hooks); live with a controller. */
  setColumnOnChange?: (colName: string, fn: ColumnOnChange) => void;
  setColumnValidator?: (colName: string, fn: ColumnValidator) => void;
  /** Grid-relative debounce (classic `this.fireOnPause` on the grid); delegates to the view. */
  fireOnPause?: (id: string, fn: () => void, delay: number) => void;
  /** Grid-parameter visibility; live only when visibility hooks are supplied. */
  show?: () => void;
  hide?: () => void;
}

/**
 * Show/hide hooks for a grid parameter. The classic
 * `canvas.viewGrid.show()/hide()` toggles the grid widget; in the new UI a grid is
 * a parameter, so this delegates to the field-display store (the same one backing
 * `item.show()/hide()`), where the script wins over static display logic.
 */
export interface GridVisibility {
  show: () => void;
  hide: () => void;
}

export interface ViewProxy extends Record<string, unknown> {
  theForm: FormProxy;
  messageBar: MessageBarHandle;
  /**
   * The hook's plain data fields, also reachable nested. Migrated scripts written
   * against the documented contract read `view.hookData.selectedRecords`; the same
   * fields stay spread on the root (`view.selectedRecords`) for scripts that use
   * the flat form. Always an object, never undefined.
   */
  hookData: Record<string, unknown>;
  viewGrid?: GridProxy;
  /** Read-only environment data (always present). */
  windowId?: string;
  callerField?: CallerField;
  parentWindow?: unknown;
  sourceView?: unknown;
  /** Classic `view.processOwnerView`: the launching tab's view (see `buildLaunchingView`). */
  processOwnerView?: Record<string, unknown>;
  activeView?: { tabId?: string };
  /** The process definition of the dialog (see `ViewData.processDefinition`). */
  processDefinition?: ProcessDefinition;
  getContextInfo: () => Record<string, unknown>;
  getView: (tabId?: string) => unknown;
  /** Lifecycle actions (live only when a `ViewController` is injected). */
  refresh?: (force?: boolean, keepEditedValues?: boolean) => void;
  fireOnPause?: (id: string, fn: () => void, delay: number) => void;
  handleReadOnlyLogic?: () => void;
  handleButtonsStatus?: () => void;
  selectAllRecords?: () => void;
  getSelection?: () => EntityData[];
  /** Footer chrome (live only with a controller). */
  popupButtons?: { members: FooterButtonHandle[] };
  /** Execute/OK button handle (live only with a controller). */
  okButton?: OkButtonHandle;
  cancelButton?: { hide: () => void; show: () => void };
  parentElement?: {
    parentElement: { closeButton: { hide: () => void; show: () => void }; closeClick: () => void };
  };
  /** Nested-process launch (live only with a controller); `standardWindow` is the classic alias. */
  openProcess?: (params: OpenProcessParams) => void;
  standardWindow?: { openProcess: (params: OpenProcessParams) => void };
  /**
   * Reproduction of Classic's `actionHandlerCall()`: submits the standard
   * execution payload to the process's configured Java class and resolves with
   * the server response. Live only when the executor is injected (the
   * `onProcess` path); deferred (throwing) otherwise.
   */
  executeProcess?: (actionValue?: string) => Promise<unknown>;
  /**
   * Opens an action-time dynamic parameter-form dialog (classic `isc.DynamicForm`
   * inside `isc.OBPopup`); resolves with the collected values or `null` on cancel.
   * Always live (no controller dependency).
   */
  openDynamicForm?: typeof openParameterDialog;
}

/** Optional extras for the grid-cell variant of the onChange hook. */
export interface ItemProxyExtras {
  rowNum?: number;
  columnName?: string;
  /**
   * The modal's shared script scope: the properties a script assigns on an item are kept for every later `getItem`
   * of the same parameter and every hook of the modal, as Classic hands out the same item object.
   */
  scriptScope?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Deferred (not-yet-implemented) classic methods, by proxy
// ---------------------------------------------------------------------------

const DEFERRED_ITEM_METHODS = [
  "setValueFromRecord",
  "setValueProgrammatically",
  "getFirstOptionValue",
  "setRequired",
  "setDisabled",
  "setTitle",
  "show",
  "hide",
  "clearValue",
  "fetchData",
  "setValueMap",
  "getValueMap",
  "redraw",
  "refreshDisplayValue",
  "resetValue",
  "setDateParameterValue",
] as const;

const DEFERRED_FORM_METHODS = ["getField", "getFields", "addField", "removeField", "focusInItem", "hideItem"] as const;

/**
 * Classic methods that become live once a `FieldController` is injected. The
 * remaining names stay deferred even with a controller because later migration
 * steps own them (`item.fetchData` and `item.canvas` belong to the embedded
 * grid).
 */
const LIVE_ITEM_METHODS: readonly string[] = [
  "fetchData",
  "setRequired",
  "setDisabled",
  "setTitle",
  "show",
  "hide",
  "clearValue",
  "setValueMap",
  "getValueMap",
  "setValueFromRecord",
  "setValueProgrammatically",
  "getFirstOptionValue",
  "redraw",
  "refreshDisplayValue",
  "resetValue",
  "setDateParameterValue",
];
const LIVE_FORM_METHODS: readonly string[] = [...DEFERRED_FORM_METHODS];

/** Deferred sets that remain when a controller IS present (single source of truth). */
const DEFERRED_ITEM_METHODS_WITH_CONTROLLER = DEFERRED_ITEM_METHODS.filter((m) => !LIVE_ITEM_METHODS.includes(m));
const DEFERRED_FORM_METHODS_WITH_CONTROLLER = DEFERRED_FORM_METHODS.filter((m) => !LIVE_FORM_METHODS.includes(m));

/** Action methods that become live once a `ViewController` is injected. */
const LIVE_VIEW_METHODS = [
  "refresh",
  "fireOnPause",
  "handleReadOnlyLogic",
  "handleButtonsStatus",
  "selectAllRecords",
  "getSelection",
] as const;

/** Method name for the nested-process launch; shared across the proxy wiring. */
const OPEN_PROCESS = "openProcess";

/** `view.executeProcess()` stays deferred unless its executor is injected. */
const EXECUTE_PROCESS_METHOD = ["executeProcess"] as const;

/** Full deferred set used when no controller is present (`getContextInfo` is always live). */
const DEFERRED_VIEW_METHODS = [...LIVE_VIEW_METHODS, OPEN_PROCESS] as const;

const DEFERRED_GRID_METHODS = [
  "setEditValue",
  "getEditValues",
  "getEditedCell",
  "getEditedRecord",
  "selectSingleRecord",
  "selectRecord",
  "deselectRecord",
  "deselectAllRecords",
  "userSelectAllRecords",
  "invalidateCache",
  "fetchData",
  "filterByEditor",
  "getTotalRows",
  "setFilterEditorCriteria",
  "getCriteria",
  "addSelectedIDsToCriteria",
  "getFieldByColumnName",
  "setRowActions",
  "setRecordComponent",
  "onRecordChange",
  "onSelectionToggle",
  "setColumnOnChange",
  "setColumnValidator",
  "fireOnPause",
  "refreshGrid",
  "setCriteria",
  "disable",
  "enable",
] as const;

/**
 * Grid methods that become live once a `GridController` is injected. The two
 * filter-editor methods stay deferred even with a controller: the new grid
 * applies filters reactively and has no SmartClient filter-editor handle to
 * drive, so they remain best-effort/unsupported (documented limitation).
 */
const LIVE_GRID_METHODS: readonly string[] = [
  "getEditedRecord",
  "getTotalRows",
  "selectRecord",
  "deselectRecord",
  "selectSingleRecord",
  "deselectAllRecords",
  "userSelectAllRecords",
  "setEditValue",
  "getEditValues",
  "getEditedCell",
  "invalidateCache",
  "fetchData",
  "getCriteria",
  "addSelectedIDsToCriteria",
  "getFieldByColumnName",
  "setRowActions",
  "setRecordComponent",
  "onRecordChange",
  "onSelectionToggle",
  "setColumnOnChange",
  "setColumnValidator",
  "fireOnPause",
  "refreshGrid",
  "setCriteria",
  "disable",
  "enable",
  "filterByEditor",
  "setFilterEditorCriteria",
];

/** Deferred set that remains when a controller IS present (single source of truth). */
const DEFERRED_GRID_METHODS_WITH_CONTROLLER = DEFERRED_GRID_METHODS.filter((m) => !LIVE_GRID_METHODS.includes(m));

/** Classic grid lifecycle callbacks assigned as properties (`grid.dataArrived = fn`). */
const GRID_CALLBACK_PROPS = ["dataArrived", "selectionChanged", "recordChange"] as const;

/** Grid visibility methods; deferred (throwing) unless visibility hooks are supplied. */
const GRID_VISIBILITY_METHODS = ["show", "hide"] as const;

/** Stable empty grid state for proxies whose data is served live by a controller. */
const EMPTY_GRID_STATE: GridState = { rows: [], selectedRecords: [] };

/** Throws a traceable error for a classic API not covered by this step. */
export function notImplemented(api: string): never {
  throw new Error(`${api} is not implemented yet`);
}

/** Assigns throwing stubs for the given deferred method names onto `target`. */
/** Flag of the stub of a Classic method the New UI does not implement yet (it throws when called). */
export const DEFERRED_API = Symbol.for("etendo.deferredApi");

/** Whether a value is the stub of a method not implemented yet. */
export function isDeferredApi(value: unknown): boolean {
  return typeof value === "function" && (value as unknown as Record<symbol, unknown>)[DEFERRED_API] === true;
}

function assignDeferred(target: Record<string, unknown>, prefix: string, methods: readonly string[]): void {
  for (const method of methods) {
    const stub = () => notImplemented(`${prefix}.${method}`);
    Object.defineProperty(stub, DEFERRED_API, { value: true });
    target[method] = stub;
  }
}

/**
 * Deferred grid data methods that must be safe NO-OPS (not throwing) when no
 * controller is live yet. A process-level `onLoad` can call `grid.fetchData()` /
 * `grid.invalidateCache()` before the embedded grid registers its controller; since
 * embedded grids fetch on mount, a pre-registration call is redundant, and the
 * functional re-fetch (after a user change) runs later when the controller IS live.
 * Keeping these as no-ops prevents a spurious "not implemented yet" from aborting onLoad.
 */
const DEFERRED_GRID_NOOP_METHODS = ["fetchData", "invalidateCache", "refreshGrid"] as const;

/** Properties the platform sets on a grid handle after building it: its view and its `OB.OnChangeRegistry` identity. */
const GRID_PLATFORM_PROPERTIES = ["view", "ID", "parameterName"] as const;

/** Assigns no-op stubs for the given method names onto `target` (overrides any throwing stub). */
function assignDeferredNoop(target: Record<string, unknown>, methods: readonly string[]): void {
  for (const method of methods) {
    target[method] = () => undefined;
  }
}

/** Reads the id of a record for `setValueFromRecord`, mirroring classic precedence. */
function recordId(record: Record<string, unknown> | undefined): unknown {
  if (!record) return "";
  return record.id ?? record.value ?? "";
}

// ---------------------------------------------------------------------------
// Selector value-map bridge
//
// Classic scripts drive a selector with `setValue(id)` + `setValueMap(map)`. The
// new-UI selectors read none of that directly: they watch the form keys
// `${field}$_entries` (the dropdown options as `{ id, label }`) and
// `${field}$_identifier` (the label shown for the current value) — the same
// contract used by FIC callouts and the form's initial state. These helpers
// translate the classic map onto those keys so the field actually updates.
// ---------------------------------------------------------------------------

/** Form-key suffix holding the label rendered for a selector's current value. */
const IDENTIFIER_KEY_SUFFIX = "$_identifier";
/** Form-key suffix holding a selector's injected dropdown options. */
const ENTRIES_KEY_SUFFIX = "$_entries";
/** Classic item properties read and written directly (`item.valueMap[id] = label`, `item.title = text`). */
const VALUE_MAP_PROPERTY = "valueMap";
const TITLE_PROPERTY = "title";
/** Key, in an item scope, of the title a script set: a symbol so it never clashes with a script property. */
const SCRIPT_TITLE = Symbol("scriptTitle");

/** Builds a normalized selector entry from one raw classic map element, or null. */
function toSelectorEntry(raw: unknown): ListOption | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = record.id ?? record.value;
  if (id === undefined || id === null) return null;
  const label = record.label ?? record.title ?? record.text ?? id;
  const value = record.value ?? id;
  return { id: String(id), value: String(value), label: String(label) };
}

/** Normalizes an array-shaped classic value map into selector entries. */
function normalizeEntryArray(map: unknown[]): ListOption[] {
  const entries: ListOption[] = [];
  for (const raw of map) {
    const entry = toSelectorEntry(raw);
    if (entry) entries.push(entry);
  }
  return entries;
}

/** Normalizes an `id → label` object map into selector entries. */
function normalizeEntryObject(map: Record<string, unknown>): ListOption[] {
  const entries: ListOption[] = [];
  for (const [id, label] of Object.entries(map)) {
    entries.push({ id, value: id, label: String(label) });
  }
  return entries;
}

/**
 * Normalizes a classic value map into the selector entry shape the new UI reads.
 * Accepts an array of `{ id?, value?, label?/title?/text? }` elements or a plain
 * `id → label` object; elements without a resolvable id are dropped.
 */
export function normalizeValueMapEntries(map: unknown): ListOption[] {
  if (Array.isArray(map)) return normalizeEntryArray(map);
  if (map && typeof map === "object") return normalizeEntryObject(map as Record<string, unknown>);
  return [];
}

/** Reads a selector's injected entries from the form, or `[]` when none are set. */
function readEntries(form: FormHandle, name: string): ListOption[] {
  const stored = form.getValues(`${name}${ENTRIES_KEY_SUFFIX}`);
  return Array.isArray(stored) ? (stored as ListOption[]) : [];
}

/**
 * Writes `${name}$_identifier` so the selector renders the label of `value`,
 * looking it up in `entries`. No-op when no entry matches (e.g. plain text
 * fields), so it is safe to call from every `setValue`.
 */
function syncSelectorIdentifier(form: FormHandle, name: string, value: unknown, entries: ListOption[]): void {
  const match = entries.find((entry) => entry.id === value || entry.value === value);
  if (!match) return;
  form.setValue(`${name}${IDENTIFIER_KEY_SUFFIX}`, match.label, { shouldDirty: true, shouldValidate: true });
}

/**
 * Classic `item.getElementValue()`: the text the field shows. A selector shows the label of its value; any other field
 * its value as text.
 */
function displayedText(form: FormHandle, name: string): string {
  const label = form.getValues(`${name}${IDENTIFIER_KEY_SUFFIX}`);
  if (typeof label === "string" && label !== "") {
    return label;
  }
  const value = form.getValues(name);
  return value === null || value === undefined ? "" : String(value);
}

/**
 * Sets a form value and keeps the selector's displayed label in sync. The label comes from the selector's entries
 * or, with a controller, from the value map a script set (Classic `item.valueMap[id] = label; item.setValue(id)`).
 */
function applyValue(form: FormHandle, name: string, value: unknown, controller?: FieldController): void {
  form.setValue(name, value, { shouldDirty: true, shouldValidate: true });
  const scriptMap = controller ? controller.getValueMap(name) : [];
  syncSelectorIdentifier(form, name, value, [...readEntries(form, name), ...scriptMap]);
}

/**
 * Refreshes the label shown for the selector's current value from a classic
 * value map. It deliberately does NOT inject the map as `$_entries`: doing so
 * would replace the datasource-driven option list, so the dropdown would only
 * offer the scripted entries. `addCurrentValueIfMissing` already surfaces the
 * current value while the datasource loads lazily, so the full option list is
 * preserved. Still forwards the raw map to the controller so list-reference
 * selectors (which read `refList`) keep working.
 */
function applyValueMap(form: FormHandle, name: string, map: unknown, controller: FieldController): void {
  const entries = normalizeValueMapEntries(map);
  syncSelectorIdentifier(form, name, form.getValues(name), entries);
  controller.setValueMap(name, map);
}

/** Returns the selector's injected entries, falling back to the controller's value map. */
function readValueMap(form: FormHandle, name: string, controller: FieldController): ListOption[] {
  const entries = readEntries(form, name);
  if (entries.length > 0) return entries;
  return controller.getValueMap(name);
}

/** A key that would read an array index or member (`"0"`, `"length"`, `"map"`): never added as a label lookup. */
function isArrayKey(options: ListOption[], key: string): boolean {
  return /^\d+$/.test(key) || Reflect.has(options, key);
}

/** The keys an option is looked up by in a Classic value map: its value and its id. */
function optionKeys(option: ListOption): string[] {
  return [...new Set([option.value, option.id].filter((key): key is string => typeof key === "string"))];
}

/**
 * The options of a value map, also readable by key as a Classic `{ id: label }` map (`valueMap[action]`). The keys
 * are non-enumerable, so iterating, spreading or serializing the options is unchanged. Keys that would read an array
 * index or member are not added.
 */
export function withLabelLookup(options: ListOption[]): ListOption[] {
  const lookup = [...options];
  for (const option of options) {
    for (const key of optionKeys(option)) {
      if (!isArrayKey(lookup, key)) {
        Object.defineProperty(lookup, key, { value: option.label, enumerable: false });
      }
    }
  }
  return lookup;
}

/** The options with the label of one key changed, or a new option for a key not present yet. */
function withOptionLabel(options: ListOption[], key: string, label: string): ListOption[] {
  const index = options.findIndex((option) => optionKeys(option).includes(key));
  if (index < 0) {
    return [...options, { id: key, value: key, label }];
  }
  return options.map((option, position) => (position === index ? { ...option, label } : option));
}

/**
 * Classic `item.valueMap`: the options as an `{ id: label }` object. Writing a key (`item.valueMap[id] = label`)
 * changes that option's label, or adds it, keeping the rest of each option.
 */
function valueMapObject(form: FormHandle, name: string, controller: FieldController): Record<string, string> {
  const options = readValueMap(form, name, controller);
  const map = Object.fromEntries(options.map((option) => [option.value ?? option.id, option.label]));
  return new Proxy(map, {
    set: (target, key, label) => {
      if (typeof key !== "string") return false;
      target[key] = String(label);
      applyValueMap(form, name, withOptionLabel(readValueMap(form, name, controller), key, String(label)), controller);
      return true;
    },
  });
}

/** Classic `item.valueMap`, read and written as a property. */
function assignValueMapProperty(item: ItemProxy, form: FormHandle, name: string, controller: FieldController): void {
  Object.defineProperty(item, VALUE_MAP_PROPERTY, {
    get: () => valueMapObject(form, name, controller),
    set: (map: unknown) => applyValueMap(form, name, map, controller),
    enumerable: true,
    configurable: true,
  });
}

/**
 * Classic `item.title`, read and written as a property. Reading returns the last title a script set in this modal
 * (kept in the item scope), or the parameter label; writing retitles the field like `item.setTitle`.
 */
function assignTitleProperty(
  item: ItemProxy,
  name: string,
  scope: Record<string, unknown>,
  parameter?: ProcessParameter,
  controller?: FieldController
): void {
  const titles = scope as Record<symbol, unknown>;
  Object.defineProperty(item, TITLE_PROPERTY, {
    get: () => (titles[SCRIPT_TITLE] as string | undefined) ?? (parameter ? parameterLabel(parameter) : name),
    set: (title: string) => {
      if (!controller) notImplemented("item.title");
      titles[SCRIPT_TITLE] = title;
      controller.setTitle(name, title);
    },
    enumerable: true,
    configurable: true,
  });
}

/**
 * Assigns the live `item` mutation methods, delegating each to the injected
 * controller (or the form handle for value-only operations). One statement per
 * method keeps the cognitive complexity flat.
 */
function assignLiveItemMethods(
  item: ItemProxy,
  form: FormHandle,
  paramName: string,
  controller: FieldController
): void {
  item.setRequired = (required = true) => controller.setRequired(paramName, required);
  item.setDisabled = (disabled = true) => controller.setDisabled(paramName, disabled);
  item.setTitle = (title: string) => controller.setTitle(paramName, title);
  item.show = () => controller.setDisplayed(paramName, true);
  item.hide = () => controller.setDisplayed(paramName, false);
  item.isVisible = () => controller.isDisplayed(paramName);
  item.setValueMap = (map: unknown) => applyValueMap(form, paramName, map, controller);
  item.getValueMap = () => withLabelLookup(readValueMap(form, paramName, controller));
  item.clearValue = () => form.setValue(paramName, null, { shouldDirty: true, shouldValidate: true });
  item.setValueFromRecord = (record: Record<string, unknown> | undefined) =>
    updateSelectorValue(form.setValue as unknown as UseFormSetValue<FieldValues>, paramName, recordId(record), record);
  // Classic `setValueProgrammatically` selects an existing option (value + label).
  // The new UI has no user `onChange` to suppress on the migrated-hook path, so
  // this maps to the same value+identifier set as `setValue`.
  item.setValueProgrammatically = (value: unknown) => applyValue(form, paramName, value, controller);
  item.getFirstOptionValue = () => readValueMap(form, paramName, controller)[0]?.value;
  item.redraw = () => {
    // No-op: react-hook-form re-renders reactively on value changes.
  };
  // Classic `refreshDisplayValue()` redraws the label of the value: the New UI keeps it in sync on every write.
  item.refreshDisplayValue = item.redraw;
  // Classic `resetValue()`: back to the value the field had when the dialog opened.
  item.resetValue = () => applyValue(form, paramName, form.getDefaultValue?.(paramName) ?? null, controller);
  item.setDateParameterValue = (date: unknown) => applyValue(form, paramName, toIsoDate(date), controller);
  assignVisibleProperty(item, paramName, controller);
  item.fetchData = (callback?: unknown) => fetchSelectorData(item, form, paramName, controller, callback);
  // Classic `textBoxStyle` (a CSS class name scripts append to): kept as a plain value, the New UI styles its fields.
  item.textBoxStyle = TEXT_BOX_STYLE;
}

/**
 * Classic `item.fetchData(callback)` on a selector: asks it for its options again and calls
 * `callback(item, dsResponse, data, dsRequest)` with them (`dsResponse.totalRows` is how many there are). A field
 * whose options no selector requests calls back with its current options.
 */
function fetchSelectorData(
  item: ItemProxy,
  form: FormHandle,
  paramName: string,
  controller: FieldController,
  callback: unknown
): void {
  const respond = (data: Record<string, unknown>[]) => {
    if (typeof callback === "function") callback(item, { status: 0, totalRows: data.length }, data, {});
  };
  const request = controller.fetchOptions?.(paramName);
  if (!request) {
    // A field whose options are not requested by a selector (a list, or a selector not drawn yet): its current options.
    respond(
      readValueMap(form, paramName, controller).map((option) => ({
        id: option.value ?? option.id,
        _identifier: option.label,
      }))
    );
    return;
  }
  request.then(respond).catch(() => {
    if (typeof callback === "function") callback(item, { status: -1, totalRows: 0 }, [], {});
  });
}

/** The class name Classic gives a form text box, read by scripts that append a style to it. */
const TEXT_BOX_STYLE = "OBFormFieldInput";

/** A date as the form keeps it (`yyyy-MM-dd`, local), or the value unchanged when it is not a `Date`. */
function toIsoDate(date: unknown): unknown {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return date;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Classic `item.visible`, read and written as a property: writing it shows or hides the field. */
function assignVisibleProperty(item: ItemProxy, paramName: string, controller: FieldController): void {
  Object.defineProperty(item, "visible", {
    get: () => controller.isDisplayed(paramName),
    set: (visible: unknown) => controller.setDisplayed(paramName, Boolean(visible)),
    enumerable: true,
    configurable: true,
  });
}

/**
 * Assigns the live `form` mutation methods. Item accessors thread the controller
 * so the returned items are themselves mutable; structural changes (add / remove
 * / focus) and visibility delegate to the controller.
 */
function assignLiveFormMethods(
  formProxy: FormProxy,
  form: FormHandle,
  parameters: ParametersMap | undefined,
  controller: FieldController,
  gridResolver?: GridResolver,
  scriptScope?: Record<string, unknown>
): void {
  const getFields = () =>
    Object.values(parameters ?? {}).map((parameter) =>
      createItemProxy(form, parameter.name, { scriptScope }, controller, gridResolver, parameter)
    );
  formProxy.getFields = getFields;
  // Classic `form.getField(nameOrIndex)`: a name finds the item as `getItem` does, a number the item at that position.
  formProxy.getField = (target: number | string) =>
    typeof target === "string" ? formProxy.getItem(target) : getFields()[target];
  formProxy.hideItem = (name: string) => controller.setDisplayed(resolveFormKey(name, parameters), false);
  formProxy.addField = (field: DynamicParameter) => controller.addField(field);
  formProxy.removeField = (target: number | string) => controller.removeField(target);
  // Classic `focusInItem` takes the item or its name.
  formProxy.focusInItem = (target: string | ItemProxy) =>
    controller.focusField(resolveFormKey(typeof target === "string" ? target : target.name, parameters));
  formProxy.markForRedraw = () => {
    // No-op: react-hook-form re-renders reactively on value changes.
  };
  Object.defineProperty(formProxy, "values", {
    get: () => valuesWithColumnNames(form.getValues() as Record<string, unknown>, parameters),
    enumerable: true,
    configurable: true,
  });
}

// ---------------------------------------------------------------------------
// Form-key resolution
// ---------------------------------------------------------------------------

/**
 * Finds the parameter a classic item name refers to. Migrated scripts address
 * items by `name`, by raw `dBColumnName`, or by the `parameters` map key (which
 * is the `dBColumnName`); all three are checked. Returns `undefined` when no
 * parameter matches.
 */
export function findParameter(name: string, parameters: ParametersMap | undefined): ProcessParameter | undefined {
  if (!parameters) return undefined;
  const byKey = parameters[name];
  if (byKey) return byKey;
  for (const parameter of Object.values(parameters)) {
    if (parameter.name === name || parameter.dBColumnName === name) return parameter;
  }
  return undefined;
}

/**
 * Resolves the react-hook-form key for a classic item name. The form is keyed by
 * `parameter.name`, so any addressing form (name / `dBColumnName` / map key) maps
 * back to its name. Falls back to the requested name when no parameter matches.
 */
export function resolveFormKey(name: string, parameters: ParametersMap | undefined): string {
  return findParameter(name, parameters)?.name ?? name;
}

// ---------------------------------------------------------------------------
// Proxy factories
// ---------------------------------------------------------------------------

/**
 * Builds the `item` proxy for a single form key. When a `controller` is given,
 * the classic mutation methods (`setRequired`, `setDisabled`, `show` / `hide`,
 * `setValueMap` / `getValueMap`, `clearValue`, `setValueFromRecord`, `redraw`)
 * become live; otherwise every classic method stays deferred.
 */
/**
 * Attaches `item.canvas` for grid parameters. With a `gridResolver` the
 * `canvas.viewGrid` handle is live when the parameter has a registered grid and
 * defers otherwise; without a resolver, accessing `canvas` throws a traceable
 * error (the embedded grid is only reachable from the modal).
 */
function assignItemCanvas(
  item: ItemProxy,
  paramName: string,
  gridResolver?: GridResolver,
  controller?: FieldController,
  scriptScope?: Record<string, unknown>
): void {
  if (!gridResolver) {
    Object.defineProperty(item, "canvas", {
      get: () => notImplemented("item.canvas"),
      enumerable: true,
      configurable: true,
    });
    return;
  }
  const visibility = controller ? buildGridVisibility(controller, paramName) : undefined;
  item.canvas = {
    viewGrid: createGridProxy(
      EMPTY_GRID_STATE,
      gridResolver(paramName),
      visibility,
      gridScopeOf(scriptScope, paramName)
    ),
    markForRedraw: () => {
      // No-op: the grid re-renders reactively from the modal's state.
    },
  };
}

/**
 * Classic `OBMultiSelectorItem.getValue()`: the selected ids as an array (`[]` when empty). The form keeps them as a
 * comma-separated text.
 */
function multiSelectorIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string" && id.length > 0);
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
}

/**
 * Coerces a numeric parameter's raw form value to a Number, mirroring classic
 * SmartClient (an Integer/Number item returns a number from `getValue()`).
 * Non-numeric parameters, empty strings, `null` and already-numeric values are
 * returned unchanged, so truthiness checks (`allSet`) keep their classic meaning.
 */
function coerceParamValue(raw: unknown, parameter?: ProcessParameter): unknown {
  if (parameter?.reference === FIELD_REFERENCE_CODES.MULTI_SELECTOR.id) return multiSelectorIds(raw);
  if (!parameter || !isNumericReference(parameter.reference)) return raw;
  if (typeof raw !== "string" || raw.trim() === "") return raw;
  const asNumber = Number(raw);
  if (Number.isNaN(asNumber)) return raw;
  return asNumber;
}

export function createItemProxy(
  form: FormHandle,
  paramName: string,
  extras: ItemProxyExtras = {},
  controller?: FieldController,
  gridResolver?: GridResolver,
  parameter?: ProcessParameter
): ItemProxy {
  const item: ItemProxy = {
    // Classic `item.name` is the column name (`dBColumnName`), as Classic names the form items: scripts compare it
    // with column names and it does not change with the language. `paramName` stays the form key behind the item.
    name: parameter?.dBColumnName || paramName,
    getValue: () => coerceParamValue(form.getValues(paramName), parameter),
    setValue: (value: unknown) => applyValue(form, paramName, value, controller),
    getElementValue: () => displayedText(form, paramName),
  };
  if (parameter?.id) item.paramId = parameter.id;
  if (extras.rowNum !== undefined) item.rowNum = extras.rowNum;
  if (extras.columnName !== undefined) item.columnName = extras.columnName;
  const scope = itemScopeOf(extras.scriptScope, paramName);
  if (controller) {
    assignLiveItemMethods(item, form, paramName, controller);
    assignValueMapProperty(item, form, paramName, controller);
    assignDeferred(item, "item", DEFERRED_ITEM_METHODS_WITH_CONTROLLER);
  } else {
    assignDeferred(item, "item", DEFERRED_ITEM_METHODS);
  }
  assignTitleProperty(item, paramName, scope ?? {}, parameter, controller);
  assignItemCanvas(item, paramName, gridResolver, controller, extras.scriptScope);
  return withScriptScope(item, scope);
}

/**
 * Builds the `form` proxy backed by react-hook-form. With a `controller` the
 * structural / visibility methods (`getItem` items become mutable too,
 * `hideItem`, `getField` / `getFields`, `addField` / `removeField`,
 * `focusInItem`, `markForRedraw`, `values`) become live; otherwise they defer.
 */
/** Whether a name is the id of a field group (a section) of the parameters, and no parameter's name. */
function isFieldGroupId(name: string, parameters: ParametersMap | undefined): boolean {
  return Object.values(parameters ?? {}).some((parameter) => parameter.fieldGroup === name);
}

/**
 * The Classic section item of a field group (`form.getItem('<fieldGroupId>')`): it shows, hides, expands and
 * collapses the section. It has no value.
 */
export function createSectionProxy(groupId: string, controller: FieldController): ItemProxy {
  return {
    name: groupId,
    getValue: () => undefined,
    setValue: () => undefined,
    show: () => controller.setSectionDisplayed?.(groupId, true),
    hide: () => controller.setSectionDisplayed?.(groupId, false),
    isVisible: () => controller.isSectionDisplayed?.(groupId) ?? true,
    expandSection: () => controller.setSectionExpanded?.(groupId, true),
    collapseSection: () => controller.setSectionExpanded?.(groupId, false),
  };
}

/**
 * Classic `item.canvas.viewGrid.view`: the grid of a form item knows the view of its form (the parameter window),
 * as the grid `onGridLoad` receives does. `item.canvas` is only read when it is a plain value: without a grid
 * resolver it is a getter that throws.
 */
function linkGridToView(item: ItemProxy, view: unknown): void {
  if (!view) return;
  const canvas = Object.getOwnPropertyDescriptor(item, "canvas")?.value as CanvasProxy | undefined;
  const grid = canvas?.viewGrid;
  if (grid && !grid.view) grid.view = view;
}

export function createFormProxy(
  form: FormHandle,
  parameters: ParametersMap | undefined,
  controller?: FieldController,
  gridResolver?: GridResolver,
  scriptScope?: Record<string, unknown>
): FormProxy {
  const formProxy: FormProxy = {
    getItem: (name: string) => {
      const parameter = findParameter(name, parameters);
      if (!parameter && controller && isFieldGroupId(name, parameters)) {
        return createSectionProxy(name, controller);
      }
      const key = parameter?.name ?? name;
      const item = createItemProxy(form, key, { scriptScope }, controller, gridResolver, parameter);
      linkGridToView(item, formProxy.paramWindow);
      return item;
    },
    getValues: () => valuesWithColumnNames(form.getValues() as Record<string, unknown>, parameters),
    redraw: () => {
      // No-op: react-hook-form re-renders reactively on value changes.
    },
  };
  // Classic `form.getValue(name)`: the value of one field, read like `form.getItem(name).getValue()`.
  formProxy.getValue = (name: string) => formProxy.getItem(name).getValue();
  if (controller) {
    assignLiveFormMethods(formProxy, form, parameters, controller, gridResolver, scriptScope);
    assignDeferred(formProxy, "form", DEFERRED_FORM_METHODS_WITH_CONTROLLER);
  } else {
    assignDeferred(formProxy, "form", DEFERRED_FORM_METHODS);
  }
  return formProxy;
}

/**
 * Re-points the read-only accessors and assigns the live mutation/data methods,
 * each delegating to the injected controller so the proxy reflects the modal's
 * current grid state. One statement per method keeps the complexity flat.
 */
function assignLiveGridMethods(grid: GridProxy, controller: GridController): void {
  grid.refreshGrid = () => controller.invalidateCache();
  grid.setCriteria = (criteria: unknown) => controller.setCriteria?.(criteria);
  grid.disable = () => controller.setDisabled?.(true);
  grid.enable = () => controller.setDisabled?.(false);
  grid.setFilterEditorCriteria = (values: unknown) => controller.setFilterEditorValues?.(values);
  grid.filterByEditor = () => controller.filterByEditor?.();
  grid.filterEditor = { getEditForm: () => ({ getValues: () => controller.getFilterEditorValues?.() ?? {} }) };
  grid.dataProperties = buildDataProperties(grid, controller, scriptScopeOf(grid));
  // Classic `this.Super(name, ...)` inside a method a script assigned to the grid (e.g. `removeRecordClick`): the
  // grid's own behavior. It takes the arguments spread or as the caller's `arguments`.
  grid.Super = (name: string, ...args: unknown[]) => controller.callDefault?.(name, superArguments(args));
  assignDataSourceProperty(grid, controller);
  grid.getData = () => ({ getLength: () => controller.getRows().length });
  grid.getSelectedRecords = () => controller.getSelectedRecords();
  grid.getRecord = (index) => controller.getRecord(index);
  grid.getRecordIndex = (record) => controller.getRecordIndex(record);
  // Classic takes a row index or a record.
  grid.getEditedRecord = (target: number | EntityData) => controller.getEditedRecord(rowIndexOf(controller, target));
  grid.getTotalRows = () => controller.getTotalRows();
  // Classic takes a row index or the record itself.
  grid.selectRecord = (target) => controller.selectRecord(rowIndexOf(controller, target));
  grid.deselectRecord = (target) => controller.deselectRecord(rowIndexOf(controller, target));
  grid.selectAllRecords = () => controller.userSelectAllRecords();
  grid.getSelection = () => controller.getSelectedRecords();
  grid.selectSingleRecord = (record) => controller.selectSingleRecord(record);
  grid.deselectAllRecords = () => controller.deselectAllRecords();
  grid.userSelectAllRecords = () => controller.userSelectAllRecords();
  grid.setEditValue = (rowIndex, colName, value) => controller.setEditValue(rowIndex, colName, value);
  grid.getEditValues = (rowIndex) => controller.getEditValues(rowIndex);
  grid.getEditedCell = (rowIndex, colName) => controller.getEditedCell(rowIndex, colName);
  grid.invalidateCache = () => controller.invalidateCache();
  grid.fetchData = (criteria) => controller.fetchData(criteria);
  grid.getCriteria = () => controller.getCriteria();
  grid.addSelectedIDsToCriteria = (criteria, preserveSelected) =>
    controller.addSelectedIDsToCriteria(criteria, preserveSelected);
  grid.getFieldByColumnName = (colName) => controller.getFieldByColumnName(colName);
  grid.rowHasErrors = (record: EntityData) => controller.rowHasErrors?.(record) ?? false;
  grid.setRowActions = (renderer) => controller.setRowActions(renderer);
  grid.setRecordComponent = (renderer) => controller.setRowActions(renderer);
  grid.onRecordChange = (fn) => controller.onRecordChange(fn);
  grid.onSelectionToggle = (fn) => controller.onSelectionToggle(fn);
  grid.setColumnOnChange = (colName, fn) => controller.setColumnOnChange(colName, fn);
  grid.setColumnValidator = (colName, fn) => controller.setColumnValidator(colName, fn);
  Object.defineProperty(grid, "data", {
    get: () => readGridData(controller),
    enumerable: true,
    configurable: true,
  });
}

/**
 * Classic `grid.dataProperties`: assigning its `transformData` makes every delivery of rows go through the script's
 * function before the grid shows them. The function is called as Classic calls it on the ResultSet: `this` reaches
 * the grid (`this.dataSource.view.viewGrid`, `parameterName`) and `this.Super(...)` returns nothing, so the usual
 * `this.Super('transformData', arguments) || newData` keeps the rows.
 */
function buildDataProperties(
  grid: GridProxy,
  controller?: GridController,
  scope?: Record<string, unknown>
): Record<string, unknown> {
  let transformData: unknown;
  const dataProperties: Record<string, unknown> = {};
  const keep = (transform: ((rows: EntityData[]) => EntityData[]) | undefined) => {
    // Kept in the grid's script scope too, so a grid that does not exist yet (onLoad) or is mounted again applies it
    // from its first delivery, as Classic does with a transform set in onLoad.
    if (scope) (scope as Record<symbol, unknown>)[ROWS_TRANSFORM] = transform;
    controller?.setTransformData?.(transform);
  };
  Object.defineProperty(dataProperties, "transformData", {
    get: () => transformData,
    set: (fn: unknown) => {
      transformData = fn;
      if (typeof fn !== "function") {
        keep(undefined);
        return;
      }
      // Read when the rows arrive: the platform names the grid after building it. The grid is the one of the
      // script scope, so the properties the script set on it elsewhere (e.g. Add Payment's `changedTrxType`, set by
      // a change function) are read here too, as Classic hands out one grid object.
      const viewGrid = withScriptScope(grid, scope);
      const resultSet = {
        dataSource: {
          view: {
            get parameterName() {
              return grid.parameterName;
            },
            viewGrid,
          },
        },
        Super: () => undefined,
      };
      keep((rows) => fn.call(resultSet, rows, {}) ?? rows);
    },
    enumerable: true,
    configurable: true,
  });
  return dataProperties;
}

/** The arguments of a Classic `Super` call: given spread, or as one `arguments` object. */
function superArguments(args: unknown[]): unknown[] {
  const [first] = args;
  const isArgumentsObject =
    args.length === 1 && !!first && typeof first === "object" && !Array.isArray(first) && "length" in first;
  return isArgumentsObject ? Array.from(first as ArrayLike<unknown>) : args;
}

/** Key, in a grid's script scope, of the transform of its delivered rows (see `buildDataProperties`). */
export const ROWS_TRANSFORM = Symbol.for("etendo.rowsTransform");

/** The script scope a grid handle was built with, if any. */
const gridScopeByHandle = new WeakMap<object, Record<string, unknown>>();
function scriptScopeOf(grid: GridProxy): Record<string, unknown> | undefined {
  return gridScopeByHandle.get(grid);
}

/** Classic grid property scripts null to hold the grid's requests. */
export const DATA_SOURCE_PROPERTY = "dataSource";

/** What `grid.dataSource` reads while the grid requests its data: a handle scripts keep to restore it later. */
const LIVE_DATA_SOURCE = Object.freeze({ live: true });

/**
 * Classic `grid.dataSource`: assigning `null` holds the grid's requests (Match Statement waits for its matching
 * algorithm so), and assigning it back (`grid.dataSource = grid.dataSourceOrig`) releases them, the grid requesting
 * its data then.
 */
function assignDataSourceProperty(grid: GridProxy, controller: GridController): void {
  Object.defineProperty(grid, DATA_SOURCE_PROPERTY, {
    get: () => (controller.isFetchHeld?.() ? null : LIVE_DATA_SOURCE),
    set: (dataSource: unknown) => controller.setFetchHeld?.(dataSource === null),
    enumerable: true,
    configurable: true,
  });
}

/** The row index of a Classic grid argument: an index as is, a record by its position. */
function rowIndexOf(controller: GridController, target: number | EntityData): number {
  return typeof target === "number" ? target : controller.getRecordIndex(target);
}

/** Defines a chained callback property (`grid.dataArrived = fn`) routed to the controller. */
function defineGridCallbackProp(
  grid: GridProxy,
  name: string,
  register: (fn: (...args: never[]) => void) => void
): void {
  let last: ((...args: never[]) => void) | undefined;
  Object.defineProperty(grid, name, {
    get: () => last,
    set: (fn) => {
      last = fn;
      if (typeof fn === "function") register(fn);
    },
    enumerable: true,
    configurable: true,
  });
}

/** Wires the classic lifecycle callback properties to the controller's subscriber sinks. */
function assignGridCallbacks(grid: GridProxy, controller: GridController): void {
  defineGridCallbackProp(
    grid,
    GRID_CALLBACK_PROPS[0],
    controller.onDataArrived as (fn: (...args: never[]) => void) => void
  );
  defineGridCallbackProp(
    grid,
    GRID_CALLBACK_PROPS[1],
    controller.onSelectionChanged as (fn: (...args: never[]) => void) => void
  );
  defineGridCallbackProp(
    grid,
    GRID_CALLBACK_PROPS[2],
    controller.onRecordChange as (fn: (...args: never[]) => void) => void
  );
}

/**
 * Builds the grid visibility hooks for a grid parameter, delegating to the field
 * controller's display store (so `canvas.viewGrid.hide()` hides the grid parameter,
 * mirroring the classic widget hide). Reuses the same `setDisplayed` path as
 * `item.show()/hide()`.
 */
export function buildGridVisibility(controller: FieldController, paramName: string): GridVisibility {
  return {
    show: () => controller.setDisplayed(paramName, true),
    hide: () => controller.setDisplayed(paramName, false),
  };
}

/**
 * Assigns the grid-relative `fireOnPause` (classic `this.fireOnPause` where `this`
 * is the grid). It delegates to the view's debouncer, read lazily from `grid.view`
 * (set by `WindowReferenceGrid` after the proxy is built), so the single shared
 * timer map and its cleanup are reused. Falls back to running immediately when no
 * debouncer is wired.
 */
function assignGridFireOnPause(grid: GridProxy): void {
  grid.fireOnPause = (id, fn, delay) => {
    const view = grid.view as ViewProxy | undefined;
    if (view?.fireOnPause) {
      view.fireOnPause(id, fn, delay);
    } else {
      fn();
    }
  };
}

/** Assigns `grid.show`/`hide` from the visibility hooks, or throwing stubs when absent. */
function assignGridVisibility(grid: GridProxy, visibility?: GridVisibility): void {
  if (!visibility) {
    assignDeferred(grid, "grid", GRID_VISIBILITY_METHODS);
    return;
  }
  grid.show = visibility.show;
  grid.hide = visibility.hide;
}

/**
 * Builds the `grid` proxy. Without a controller it is read-only over the given
 * `state` (the plain `onGridLoad` snapshot and unit tests), and every mutation
 * method defers. With a `GridController` the full surface becomes live, served
 * from the modal's current grid state, and the lifecycle callbacks are wired.
 * `visibility`, when supplied, makes `show()`/`hide()` toggle the grid parameter.
 */
/**
 * Classic reads of the grid that need nothing but its selection: `grid.selectedIds`, `grid.getSelectedRecord()`, and
 * the column width fitting, which the New UI grid does by itself (so it does nothing).
 */
function assignClassicGridReads(grid: GridProxy): void {
  grid.getSelectedRecord = () => grid.getSelectedRecords()[0] ?? null;
  // Classic Pick & Execute `pneSelectedRecords`: the selected records with the values edited in them.
  Object.defineProperty(grid, "pneSelectedRecords", {
    get: () =>
      grid.getSelectedRecords().map((record) => {
        const index = grid.getRecordIndex(record);
        const readEdits = grid.getEditValues;
        const edits = readEdits && !isDeferredApi(readEdits) && index >= 0 ? readEdits(index) : {};
        return { ...record, ...edits };
      }),
    enumerable: true,
    configurable: true,
  });
  // Classic `grid.parentElement.messageBar`: the message bar of the dialog the grid belongs to.
  Object.defineProperty(grid, "parentElement", {
    get: () => ({ messageBar: (grid.view as ViewProxy | undefined)?.messageBar }),
    enumerable: true,
    configurable: true,
  });
  Object.defineProperty(grid, "selectedIds", {
    get: () => grid.getSelectedRecords().map((record) => record.id),
    enumerable: true,
    configurable: true,
  });
  grid.setAutoFitFieldWidths = () => undefined;
  grid.autoFitFieldWidths = () => undefined;
}

/**
 * Builds the grid handle of the scripts. With the modal's `scriptScope` (see {@link gridScopeOf}), the properties a
 * script assigns on the grid are kept for every later handle of the same grid parameter, as Classic hands out the
 * same grid object.
 */
export function createGridProxy(
  state: GridState,
  controller?: GridController,
  visibility?: GridVisibility,
  scriptScope?: Record<string, unknown>
): GridProxy {
  const gridProxy: GridProxy = {
    getData: () => ({ getLength: () => state.rows.length }),
    getSelectedRecords: () => state.selectedRecords,
    getRecord: (index: number) => state.rows[index],
    getRecordIndex: (record: EntityData) => state.rows.findIndex((row) => row.id === record?.id),
    data: buildGridData(state.rows, state.rows.length),
  };
  if (scriptScope) gridScopeByHandle.set(gridProxy, scriptScope);
  if (controller) {
    assignLiveGridMethods(gridProxy, controller);
    assignGridCallbacks(gridProxy, controller);
    assignDeferred(gridProxy, "grid", DEFERRED_GRID_METHODS_WITH_CONTROLLER);
    assignGridFireOnPause(gridProxy);
  } else {
    assignDeferred(gridProxy, "grid", DEFERRED_GRID_METHODS);
    // Pre-registration fetch/invalidate are redundant (the grid fetches on mount),
    // so make them safe no-ops instead of throwing — see DEFERRED_GRID_NOOP_METHODS.
    assignDeferredNoop(gridProxy, DEFERRED_GRID_NOOP_METHODS);
    // A transform set before the grid exists waits in its script scope.
    gridProxy.dataProperties = buildDataProperties(gridProxy, undefined, scriptScope);
  }
  assignGridVisibility(gridProxy, visibility);
  assignClassicGridReads(gridProxy);
  // Declared as own properties so the platform's later writes (`grid.view = view`, the registry identity) stay on
  // this handle: in the script scope they would be shared by every handle and invisible to `grid.fireOnPause`.
  for (const property of GRID_PLATFORM_PROPERTIES) {
    gridProxy[property] = undefined;
  }
  return withScriptScope(gridProxy, scriptScope);
}

/**
 * Builds the Classic view of the launching tab (`view.parentWindow.activeView`, `view.processOwnerView`): the tab
 * metadata, the context of its record, its selection (`viewGrid.getSelectedRecords()`, `lastRecordSelected`), its
 * message bar and its reload (`refresh()`, `viewGrid.refreshGrid()`, `viewForm.refresh()`). `parentView` reloads the
 * tabs above it and reads the same context.
 */
export function buildLaunchingView(tab: LaunchingTab): Record<string, unknown> {
  const selected = () => tab.getSelectedRecords();
  const handle: Record<string, unknown> = {
    ...tab.sourceView,
    // Classic `view.tabId`: the launching tab's id.
    tabId: (tab.sourceView as { id?: unknown }).id,
    getContextInfo: tab.sourceView.getContextInfo,
    viewGrid: {
      getSelectedRecords: selected,
      getSelectedRecord: () => selected()[0] ?? null,
      refreshGrid: tab.refresh,
      invalidateCache: tab.refresh,
    },
    viewForm: { refresh: tab.refresh },
    messageBar: {
      setMessage: (type: string, title: string | null | undefined, text: string) =>
        tab.showMessage(type, title ?? null, text),
      hide: () => undefined,
    },
    refresh: tab.refresh,
    refreshCurrentRecord: tab.refresh,
    // The New UI reloads the grid and the form of the tab together, so a script needs no form/grid branch.
    isShowingForm: false,
  };
  Object.defineProperty(handle, "lastRecordSelected", { get: () => selected()[0], enumerable: false });
  handle.parentView = {
    getContextInfo: tab.sourceView.getContextInfo,
    refresh: tab.refreshParents,
    refreshCurrentRecord: tab.refreshParents,
    viewForm: { refresh: tab.refreshParents },
    viewGrid: { refreshGrid: tab.refreshParents, invalidateCache: tab.refreshParents },
    isShowingForm: false,
  };
  return handle;
}

/**
 * Classic `view.parentWindow.views[0]` of a process dialog. `parentWindow` is the standard window and its first view
 * is a direct child of the root tab (Classic registers a view after its child views), so `getParentRecord()` is the
 * record selected in the root tab: the invoice for a process of its Payment Plan (APRM `addNew` reads the invoice's
 * `invoiceDate` and `paymentMethod`). Without the root record, the record the process was opened from.
 */
function pickAndExecuteView(launchingView: Record<string, unknown>, tab: LaunchingTab): Record<string, unknown> {
  const viewGrid = launchingView.viewGrid as { getSelectedRecords: () => EntityData[] };
  return {
    parentView: launchingView,
    getParentRecord: () => {
      if (tab.getRootRecord) return tab.getRootRecord();
      const selected = viewGrid.getSelectedRecords();
      return selected.length === 1 ? selected[0] : null;
    },
  };
}

/**
 * Builds the classic `view.parentWindow` handle. With the launching tab, `view` and `activeView` are that tab's
 * Classic view ({@link buildLaunchingView}): its context, selection, messages and reload. Without it (plain tests),
 * they alias the process view's context accessors, the New UI keeping a single context. The original `parentWindow`
 * data (the Tab) is preserved so scripts reading tab fields off `parentWindow` keep working.
 */
function buildParentWindow(
  parentWindow: unknown,
  parentView: Pick<ViewProxy, "getContextInfo" | "getView">,
  launchingView?: Record<string, unknown>,
  launchingTab?: LaunchingTab
): Record<string, unknown> {
  const base = parentWindow && typeof parentWindow === "object" ? (parentWindow as Record<string, unknown>) : {};
  if (launchingView && launchingTab) {
    const views = [pickAndExecuteView(launchingView, launchingTab)];
    return { ...base, view: launchingView, activeView: launchingView, views };
  }
  const accessors = { getContextInfo: parentView.getContextInfo, getView: parentView.getView };
  // Classic two-tier fallback `parentWindow.activeView[.parentView].getContextInfo(...)`. The new UI
  // keeps a single context, so activeView and its parentView alias the same accessors.
  const activeView = { ...accessors, parentView: { ...accessors } };
  return { ...base, view: accessors, activeView };
}

/**
 * The form values keyed by parameter column name (`dBColumnName`), as Classic keys a parameter
 * window's context: handlers read it so (e.g. `difference` for Add Payment's overpayment action).
 */
export function valuesByColumnName(
  values: Record<string, unknown>,
  parameters: ParametersMap | undefined
): Record<string, unknown> {
  const byColumn: Record<string, unknown> = {};
  for (const parameter of Object.values(parameters ?? {})) {
    if (parameter.dBColumnName && parameter.name in values) {
      byColumn[parameter.dBColumnName] = values[parameter.name];
    }
  }
  return byColumn;
}

/**
 * The form values keyed both by form key and by column name (`dBColumnName`), as Classic `form.getValues()` returns
 * them by column name. The column name wins when it equals another parameter's form key.
 */
export function valuesWithColumnNames(
  values: Record<string, unknown>,
  parameters: ParametersMap | undefined
): Record<string, unknown> {
  return { ...values, ...valuesByColumnName(values, parameters) };
}

/** Read-only environment data and the always-live context accessors. */
function assignViewData(
  view: ViewProxy,
  form: FormHandle,
  data: ViewData,
  self: ViewProxy = view,
  parameters?: ParametersMap
): void {
  view.windowId = data.windowId;
  view.callerField = data.callerField;
  const launchingView = data.launchingTab ? buildLaunchingView(data.launchingTab) : undefined;
  view.sourceView = launchingView ?? data.sourceView;
  if (launchingView) view.processOwnerView = launchingView;
  view.activeView = { tabId: data.activeTabId };
  view.processDefinition = data.processDefinition;
  // Context map = the launching tab id (so classic `contextInfo.inpTabId` resolves), overlaid with
  // the parent record fields and the current parameter values (real values win over the default).
  // The parameter values are also keyed by column name, as Classic does.
  view.getContextInfo = () => {
    const values = form.getValues() as Record<string, unknown>;
    return {
      inpTabId: data.activeTabId,
      ...(data.parentRecord ?? {}),
      ...valuesWithColumnNames(values, parameters),
      ...(data.getGridValues?.() ?? {}),
    };
  };
  // Best-effort: only the current view is reachable from the modal. A matching
  // tabId returns this view; any other id returns a minimal read-only handle.
  view.getView = (tabId?: string) => (tabId === undefined || tabId === data.activeTabId ? self : { tabId });
  // Classic `view.parentWindow.view.getContextInfo()` idiom (built after the accessors above), with the Classic
  // `parentWindow.windowId` of the launching window.
  view.parentWindow = {
    windowId: data.windowId,
    ...buildParentWindow(data.parentWindow, view, launchingView, data.launchingTab),
  };
}

/** Lifecycle action methods, each delegating to the injected controller. */
function assignViewActions(view: ViewProxy, controller: ViewController): void {
  view.refresh = (force, keepEditedValues) => controller.refresh(force, keepEditedValues);
  view.fireOnPause = (id, fn, delay) => controller.fireOnPause(id, fn, delay);
  view.handleReadOnlyLogic = () => controller.handleReadOnlyLogic();
  view.handleButtonsStatus = () => controller.handleButtonsStatus();
  view.selectAllRecords = () => controller.selectAllRecords();
  view.getSelection = () => controller.getSelection();
}

/** Nested-process launch plus the classic `standardWindow.openProcess` alias. */
function assignNestedViewActions(view: ViewProxy, controller: ViewController): void {
  view.openProcess = (params) => controller.openProcess(params);
  view.standardWindow = { openProcess: (params) => controller.openProcess(params) };
  // Classic `view.parentWindow.view.standardWindow.openProcess(...)`, from the launching tab's view.
  const parentView = (view.parentWindow as Record<string, unknown> | undefined)?.view as
    | Record<string, unknown>
    | undefined;
  if (parentView) parentView.standardWindow = view.standardWindow;
}

/**
 * Assigns `view.okButton`. With a controller the handle reads/forces the live
 * execute-button state; without one its methods defer (throwing a traceable
 * error), matching the rest of the view's controller-gated surface.
 */
function assignOkButton(view: ViewProxy, controller?: ViewController): void {
  if (!controller) {
    view.okButton = {
      isEnabled: () => notImplemented("view.okButton.isEnabled"),
      enable: () => notImplemented("view.okButton.enable"),
    };
    return;
  }
  view.okButton = {
    isEnabled: () => controller.isOkButtonEnabled(),
    enable: () => controller.enableOkButton(),
  };
}

/** Footer chrome handles (`popupButtons` / `cancelButton` / the close `X`). */
function assignFooterChrome(view: ViewProxy, controller: ViewController): void {
  const buttons = controller.getFooterButtons();
  // Classic keeps the buttons in a layout: `popupButtons.members[0].members`. The New UI list is flat, so its first
  // button also answers `members` with the whole list (not enumerable, so the flat list reads the same).
  if (buttons[0])
    Object.defineProperty(buttons[0], "members", { value: buttons, enumerable: false, configurable: true });
  view.popupButtons = { members: buttons };
  view.cancelButton = {
    hide: () => controller.setCancelHidden(true),
    show: () => controller.setCancelHidden(false),
  };
  view.parentElement = {
    parentElement: {
      closeButton: {
        hide: () => controller.setCloseHidden(true),
        show: () => controller.setCloseHidden(false),
      },
      closeClick: () => controller.close?.(),
    },
  };
}

/**
 * Builds the canonical `view` proxy shared by every migrated hook. `viewGrid` is
 * set for grid-typed parameters. Read-only data and `getContextInfo` / `getView`
 * are always present; the lifecycle actions and footer chrome become live only
 * when a `ViewController` is injected, and stay deferred (throwing stubs)
 * otherwise. `openProcess` (and its `standardWindow` alias) is live with a
 * controller and deferred without one.
 *
 * `hookData` carries the plain data fields the onLoad / onProcess scripts read
 * directly off their second argument (`selectedRecords`, `recordIds`, …). It is
 * spread first so the canonical `view` surface always takes precedence over any
 * stray key, keeping "the second argument is the view" uniform across hooks, and
 * is *also* attached nested as `view.hookData` — the form the migration guide
 * documents. Both spellings resolve to the same fields.
 */
/**
 * Shares the properties a script adds to its `view` across every view of the same
 * modal, as Classic hands every hook the same view object: a property the script
 * assigns that the view does not define (e.g. `view.unmatchButton` set in onLoad)
 * is stored in `scope` and read back from any view holding the same scope. The
 * view's own properties (platform surface, hook data) stay per view. Enumeration,
 * spreads and JSON only see the view's own properties. Without a scope the view is
 * returned unchanged.
 *
 * @param view The view object (its own keys stay its own).
 * @param scope The modal's shared store, or undefined.
 */
export function withScriptScope<T extends object>(view: T, scope?: Record<string, unknown>): T {
  if (!scope) return view;
  return new Proxy(view, {
    get: (target, key, receiver) =>
      typeof key === "string" && !Reflect.has(target, key) ? scope[key] : Reflect.get(target, key, receiver),
    set: (target, key, value, receiver) => {
      if (typeof key !== "string" || Object.prototype.hasOwnProperty.call(target, key)) {
        return Reflect.set(target, key, value, receiver);
      }
      scope[key] = value;
      return true;
    },
    has: (target, key) => Reflect.has(target, key) || (typeof key === "string" && key in scope),
    // `delete view.flag` removes a property the script assigned (kept in the scope), as on a Classic object.
    deleteProperty: (target, key) => {
      if (typeof key !== "string" || Object.prototype.hasOwnProperty.call(target, key)) {
        return Reflect.deleteProperty(target, key);
      }
      delete scope[key];
      return true;
    },
  });
}

/**
 * The scope of the `form` of each modal, keyed by the modal's view scope: Classic hands every hook
 * the same form object too, so a property a script adds to it (e.g. Add Payment's
 * `form._overpaymentOriginalValueMap`, set in onLoad and read on a later change) is kept.
 */
const formScopes = new WeakMap<Record<string, unknown>, Record<string, unknown>>();

function formScopeOf(scope?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!scope) return undefined;
  let formScope = formScopes.get(scope);
  if (!formScope) {
    formScope = {};
    formScopes.set(scope, formScope);
  }
  return formScope;
}

/**
 * The scopes of the items of each modal, keyed by the modal's view scope and then by the item's form key: Classic
 * hands out the same item object, so a property a script adds to an item is kept for the rest of the modal.
 */
const itemScopes = new WeakMap<Record<string, unknown>, Map<string, Record<string, unknown>>>();

/** The scope under `name` of a modal scope, in one of the nested scope maps (items, grids). */
function nestedScopeOf(
  scopes: WeakMap<Record<string, unknown>, Map<string, Record<string, unknown>>>,
  scope: Record<string, unknown> | undefined,
  name: string
): Record<string, unknown> | undefined {
  if (!scope) return undefined;
  let named = scopes.get(scope);
  if (!named) {
    named = new Map();
    scopes.set(scope, named);
  }
  let nested = named.get(name);
  if (!nested) {
    nested = {};
    named.set(name, nested);
  }
  return nested;
}

function itemScopeOf(scope: Record<string, unknown> | undefined, name: string): Record<string, unknown> | undefined {
  return nestedScopeOf(itemScopes, scope, name);
}

/** The scopes of the grids of each modal, keyed by the modal's view scope and then by the grid parameter. */
const gridScopes = new WeakMap<Record<string, unknown>, Map<string, Record<string, unknown>>>();

/** The script scope of a grid parameter in a modal, or undefined without a modal scope. */
export function gridScopeOf(
  scope: Record<string, unknown> | undefined,
  name: string
): Record<string, unknown> | undefined {
  return nestedScopeOf(gridScopes, scope, name);
}

function emptyScope(scope: Record<string, unknown>): void {
  for (const key of Object.keys(scope)) {
    delete scope[key];
  }
}

/** Empties a modal's shared script scope, its form's, items' and grids', in place (their identity stays stable). */
export function clearScriptScope(scope: Record<string, unknown>): void {
  emptyScope(scope);
  const formScope = formScopes.get(scope);
  if (formScope) emptyScope(formScope);
  itemScopes.get(scope)?.clear();
  gridScopes.get(scope)?.clear();
}

export function createViewProxy(
  form: FormHandle,
  parameters: ParametersMap | undefined,
  deps: {
    messageBar: MessageBarHandle;
    grid?: GridProxy;
    controller?: FieldController;
    viewController?: ViewController;
    gridResolver?: GridResolver;
    data?: ViewData;
    hookData?: Record<string, unknown>;
    /** Executor for `view.executeProcess()` (the `actionHandlerCall()` reproduction). */
    executeProcess?: (actionValue?: string) => Promise<unknown>;
  }
): ViewProxy {
  const formProxy = createFormProxy(form, parameters, deps.controller, deps.gridResolver, deps.data?.scriptScope);
  const view = {
    ...(deps.hookData ?? {}),
    // Declared after the spread so a stray `hookData` key inside the data can
    // never shadow the canonical nested accessor.
    hookData: deps.hookData ?? {},
    // The form shares script-assigned properties across the modal's hooks, as the view does.
    theForm: withScriptScope(formProxy, formScopeOf(deps.data?.scriptScope)),
    messageBar: deps.messageBar,
  } as ViewProxy;
  // The returned view: the same object, sharing script-assigned properties across the modal's views.
  const self = withScriptScope(view, deps.data?.scriptScope);
  // Classic `form.paramWindow`: the parameter window (view) the form belongs to.
  formProxy.paramWindow = self;
  if (deps.grid) view.viewGrid = deps.grid;

  assignViewData(view, form, deps.data ?? {}, self, parameters);

  if (deps.viewController) {
    assignViewActions(view, deps.viewController);
    assignFooterChrome(view, deps.viewController);
    assignNestedViewActions(view, deps.viewController);
  } else {
    assignDeferred(view, "view", DEFERRED_VIEW_METHODS);
  }
  assignOkButton(view, deps.viewController);

  if (deps.executeProcess) {
    view.executeProcess = deps.executeProcess;
  } else {
    assignDeferred(view, "view", EXECUTE_PROCESS_METHOD);
  }
  // Always-live (no controller dependency): opens an action-time dynamic parameter form.
  view.openDynamicForm = openParameterDialog;
  return self;
}
