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

export type WindowId = string;

export interface CachedData<T> {
  updatedAt: number;
  value: T;
}

export interface CacheStore<T> extends Map<string, CachedData<T>> {}

export interface BaseCriteria {
  fieldName: string;
  operator: string;
  value: string | number | string[] | undefined;
  /** Lower limit of a `betweenInclusive` criterion. */
  start?: string | number;
  /** Upper limit of a `betweenInclusive` criterion. */
  end?: string | number;
}

export interface CompositeCriteria {
  operator: "and" | "or";
  criteria: BaseCriteria[];
}

export type Criteria = BaseCriteria | CompositeCriteria;

export type MRT_ColumnFiltersState = {
  id: string;
  value: unknown;
}[];
export interface DatasourceParams {
  windowId?: string;
  tabId?: string;
  columns?: string[];
  startRow?: number;
  endRow?: number;
  sortBy?: string;
  criteria?: Criteria[] | string | Record<string, unknown>;
  operationType?: "fetch" | "add" | "update" | "remove";
  isSorting?: boolean;
  isImplicitFilterApplied?: boolean;
  isPickAndEdit?: boolean;
  operator?: "and" | "or";
  parentId?: string;
}

export interface DatasourceOptions {
  columns?: string[];
  sortBy?: string;
  criteria?: Criteria[] | string | Record<string, unknown>;
  operationType?: "fetch" | "add" | "update" | "remove";
  isSorting?: boolean;
  isImplicitFilterApplied?: boolean;
  operator?: "and" | "or";
  pageSize?: number;
  headers?: Record<string, string>;
  tabId?: string;
  windowId?: string;
  language?: string;
  parentId?: string | number;
  referencedTableId?: string;
  [key: string]: unknown;
}

export interface ProcessAction extends Record<string, unknown> {
  id: string;
  name: string;
  /** Relative path to the Classic action page (e.g. "/SalesOrder/Header_Edition.html"). Resolved by the backend. */
  url?: string;
  /** Value for the Classic Command parameter (e.g. "BUTTONDocAction104", "DEFAULT"). Resolved by the backend. */
  command?: string;
  /** DB column name of the table primary key (e.g. "C_Order_ID"). Resolved by the backend. */
  keyColumnName?: string;
  /** Input parameter name for the record ID in the Classic request (same as keyColumnName). Resolved by the backend. */
  inpkeyColumnId?: string;
  /**
   * Additional `inp{...}` parameters to send with the legacy request. Values may be literals
   * or placeholders (`$recordId`, `$windowId`, `$tabId`, `$tableId`, `$record.<DBColumnName>`).
   * The backend derives one entry per active column of the tab's table, mirroring the hidden
   * inputs the Classic form would have submitted.
   */
  additionalParameters?: Record<string, string>;
}

export interface GridProps {
  sort: number;
  autoExpand: boolean;
  editorProps: {
    displayField: string;
    valueField: string;
  };
  displaylength: number;
  fkField: boolean;
  selectOnClick: boolean;
  canSort: boolean;
  canFilter: boolean;
  showHover: boolean;
  filterEditorProperties: {
    keyProperty: string;
  };
  showIf: string;
}

export interface ReadOnlyState {
  readOnly: boolean;
  readOnlyLogicExpr?: string;
  readOnlyReason?: "FIELD_READONLY" | "READONLY_LOGIC" | "ACCESS_LEVEL";
}

export interface RefListField {
  id: string;
  label: string;
  value: string;
  color?: string;
  /** `false` when the value is inactive in the dictionary; Classic does not offer it in dropdowns. */
  active?: boolean;
}

export interface SelectorColumn {
  id: string;
  header: string;
  accessorKey: string;
  enableSorting?: boolean;
  enableFiltering?: boolean;
  referenceId?: string;
  sortNo?: number;
  [key: string]: unknown;
}

export interface SelectorOutField {
  type: "field" | "calloutInput";
  selectorFieldProperty: string;
  targetColumnName?: string | null;
  targetHqlName?: string | null;
  suffix?: string | null;
}

export interface ADColumn {
  $ref?: string;
  _entityName?: string;
  _identifier?: string;
  id?: string;
  active?: boolean;
  client?: string;
  organization?: string;
  module?: string;
  recordTime?: number;
  dBColumnName?: string;
  name?: string;
  description?: string;
  helpComment?: string;
  table?: string;
  table$_identifier?: string;
  sequenceNumber?: number;
  position?: number;
  length?: number;
  reference?: string;
  reference$_identifier?: string;
  referenceSearchKey?: string | null;
  referenceSearchKey$_identifier?: string;
  mandatory?: boolean;
  updatable?: boolean;
  keyColumn?: boolean;
  identifier?: boolean;
  secondaryKey?: boolean;
  translation?: boolean;
  transient?: boolean;
  transientCondition?: string | null;
  allowFiltering?: boolean;
  allowSorting?: boolean;
  allowedCrossOrganizationReference?: boolean;
  filterColumn?: boolean;
  linkToParentColumn?: boolean;
  childPropertyInParentEntity?: boolean;
  storedInSession?: boolean;
  excludeAudit?: boolean;
  isautosave?: boolean;
  displayEncription?: boolean;
  deencryptable?: boolean;
  defaultValue?: string | null;
  valueFormat?: string | null;
  maxValue?: string | null;
  minValue?: string | null;
  sqllogic?: string | null;
  readOnlyLogic?: string | null;
  validation?: string | null;
  callout?: string | null;
  calloutFunction?: string | null;
  imageHeight?: number | null;
  imageWidth?: number | null;
  imageSizeValuesAction?: string;
  developmentStatus?: string;
  entityAlias?: string | null;
  useAutomaticSequence?: boolean;
  validateOnNew?: boolean;
  process?: string | null;
  oBUIAPPProcess?: string | null;
  oBUIAPPProcess$_identifier?: string;
  applicationElement?: string;
  applicationElement$_identifier?: string;
  propertyPath?: string;
  [key: string]: unknown;
}

export interface Field {
  hqlName: string;
  inputName: string;
  columnName: string;
  readOnlyState?: ReadOnlyState;
  process: string;
  shownInStatusBar: boolean;
  tab: string;
  displayed: boolean;
  startnewline: boolean;
  startinoddcolumn: boolean;
  displayOnSameLine: boolean;
  obuiappColspan: number | null;
  obuiappRowspan: number | null;
  displayEncription?: boolean;
  readOnly?: boolean;
  displayFieldOnly?: boolean;
  displayedLength?: number;
  isFirstFocusedField?: boolean;
  ignoreInWad?: boolean;
  recordSortNo?: number | null;
  obuiappDefaultExpression?: string | null;
  obuiappSummaryfn?: string | null;
  obuiappValidator?: string | null;
  oBUIAPPShowSummary?: boolean;
  obuiselOutfield?: string | null;
  onChangeFunction?: string | null;
  etrxFilterClause?: string | null;
  displayLogic?: string | null;
  displaylogicgrid?: string | null;
  showInGridView: boolean;
  fieldGroup$_identifier: string;
  fieldGroup: string;
  isMandatory: boolean;
  column: ADColumn;
  name: string;
  id: string;
  module: string;
  hasDefaultValue: boolean;
  refColumnName: string;
  targetEntity: string;
  gridProps: GridProps;
  type: string;
  field: unknown[];
  selector?: {
    hasTableRelated?: boolean;
    hasProcessDefinitionRelated?: boolean;
    gridColumns?: SelectorColumn[];
    /** Columns of the dropdown, display field first (Classic "picklist"). */
    pickListColumns?: SelectorColumn[];
    outFields?: SelectorOutField[];
    [key: string]: unknown;
  };
  refList: RefListField[];
  referencedEntity: string;
  referencedWindowId: string;
  referencedTabId: string;
  displayLogicExpression?: string;
  gridDisplayLogicExpression?: string;
  readOnlyLogicExpression?: string;
  isReadOnly: boolean;
  isDisplayed: boolean;
  gridPosition?: number;
  sequenceNumber: number;
  isUpdatable: boolean;
  description: string;
  helpComment: string;
  processDefinition?: ProcessDefinition;
  processAction?: ProcessAction;
  etmetaCustomjs?: string | null;
  isActive: boolean;
  /** AD_Field.ISACTIVE, as sent on the wire (isActive above is not actually populated by the backend). */
  active?: boolean;
  gridDisplayLogic: string;
  /**
   * Indicates if this field contains the parent record ID in a hierarchical tab structure.
   * Used during URL state recovery to traverse from child records up to parent records.
   * The field KEY (not the value of this property) is used to access the parent record ID
   * from the child record's data (e.g., record["cBpartnerId"]).
   */
  isParentRecordProperty?: boolean;
  /**
   * Indicates if the role has access to the window linked to this field.
   */
  isReferencedWindowAccessible?: boolean;
  /**
   * Whether the current role can run the process of this button field (Role Process Access).
   * `false` keeps the button visible but disabled, as Classic does. Absent means accessible.
   */
  isProcessAccessible?: boolean;
  isAuditField?: boolean;
  /**
   * The hqlName of the color field in the referenced entity.
   * When set, the UI will look for `{fieldHqlName}${colorFieldName}` in row data
   * and render the value as a colored badge/tag.
   * Only relevant for TABLEDIR/FK fields pointing to entities with a Color reference field.
   */
  colorFieldName?: string;
  /**
   * SmartClient client-side class name (e.g. "SalesOrderTabLink").
   * When set, the field should be rendered as a navigable link in the grid.
   */
  clientclass?: string | null;
  /**
   * When true, the field group (subsection) starts collapsed in the form.
   * When false or undefined, the field group starts expanded.
   */
  fieldGroupCollapsed?: boolean;
  /**
   * Translated display name of the field group in the user's current language.
   * Falls back to the base-language name when no translation exists.
   * Takes precedence over fieldGroup$_identifier for group header rendering.
   */
  fieldGroupName?: string;
  /**
   * When true, this column is marked as ISSELECTIONCOLUMN=Y in AD_COLUMN.
   * The grid toolbar renders a default quick-filter input for these columns.
   */
  isSelectionColumn?: boolean;
}

export interface Option<T extends string = string> {
  title: string;
  value: T;
  id: string;
}

export interface ValueWithIdentifier {
  value: unknown;
  identifier: string;
}

export interface Column {
  fieldGroup?: string;
  header: string;
  id: string;
  accessorFn: (v: Record<string, unknown>) => unknown;
  columnName: string;
  isMandatory?: boolean;
  name: string;
  reference?: string;
  _identifier: string;
  displayType?: string;
  column?: Record<string, string>;
  referencedWindowId?: string;
  [key: string]: unknown;
  fieldId?: string;
  customJs?: string | null;
  referencedTabId: string | null;
  isReferencedWindowAccessible?: boolean;
  isAuditField?: boolean;
  /**
   * The hqlName of the color field in the referenced entity.
   * When set, the cell will render as a colored Tag using the color from
   * `{columnName}${colorFieldName}` in the row data.
   */
  colorFieldName?: string;
  /**
   * SmartClient client-side class name (e.g. "SalesOrderTabLink").
   * When set, the column should be rendered as a navigable link in the grid.
   */
  clientclass?: string | null;
  /**
   * When true, this column is marked ISSELECTIONCOLUMN=Y and should be shown
   * as a default quick-filter input in the grid toolbar.
   */
  isSelectionColumn?: boolean;
}

export interface MappedField {
  name: string;
  label: string;
  type: FieldType;
  referencedTable?: string;
  required?: boolean;
}

export enum FieldType {
  TEXT = "text",
  NUMBER = "number",
  DATE = "date",
  BOOLEAN = "boolean",
  SELECT = "select",
  SEARCH = "search",
  TABLEDIR = "tabledir",
  QUANTITY = "quantity",
  LIST = "list",
  BUTTON = "button",
  WINDOW = "window",
  DATETIME = "datetime",
  TIME = "time",
  IMAGE = "image",
}

export interface MappedTab {
  id: string;
  name: string;
  fields: Record<string, MappedField>;
}

export interface MappedData {
  id: string;
  name: string;
  tabs: MappedTab[];
  fields?: MappedField[];
}

export interface ViewStandardProperties extends Record<string, unknown> {}

export interface WindowMetadataProperties {
  windowId: string;
  multiDocumentEnabled: boolean;
  viewProperties: {
    fields: Field[];
    tabTitle: string;
    entity: string;
    statusBarFields: unknown[];
    iconToolbarButtons: unknown[];
    actionToolbarButtons: unknown[];
    isDeleteableTable: boolean;
    tabId: string;
    moduleId: string;
    showCloneButton: boolean;
    askToCloneChildren: boolean;
    standardProperties: ViewStandardProperties;
    showParentButtons: boolean;
    buttonsHaveSessionLogic: boolean;
    initialPropertyToColumns: unknown[]; // Define if known
  };
}

export enum UIPattern {
  READ_ONLY = "RO",
  EDIT_ONLY = "SR",
  EDIT_AND_DELETE_ONLY = "ED",
  STANDARD = "STD",
  PICK_AND_EXECUTE = "OBUIAPP_PickAndExecute",
  /**
   * Process-only pattern. A Manual process has no `OBUIAPP_Parameter` rows: its
   * whole behaviour lives in the mandatory Handler field (`OBUIAPP_Process.Classname`),
   * which for this pattern holds a **client-side JS namespace** (e.g.
   * `OB.AEATSII.send`), not a Java `ActionHandler`. See `isManualProcess`.
   */
  MANUAL = "M",
  /** Process-only pattern: a background/action process defined in the dictionary. */
  ACTION = "A",
}

export interface AuxiliaryInput {
  id: string;
  name: string;
  validationCode: string;
}

/**
 * Print / Email toolbar configuration of a tab, computed by the metadata backend with the same
 * rules as the classic UI (`OBViewTab.getIconButtons` and `OBViewTab.PrintButton`).
 */
export interface TabPrintConfig {
  /** Classic print URL of the tab print process (`OBViewTab.getPrintUrl`), e.g. `../orders/print.html`. */
  url: string;
  /** Whether the Email button is offered: print processes of orders, invoices and payments. */
  hasEmail: boolean;
  /** Whether printing is delegated to the classic `PrinterReports` page (not a PrintController document). */
  legacy: boolean;
  /** The print process `isDirectPrint` flag, sent as classic `inpdirectprint`. */
  directPrint: boolean;
  /** Request parameter name of the tab key column (classic `inpKeyName`), e.g. `inpcBpartnerId`. */
  keyParam: string | null;
}

export interface Tab {
  uIPattern: UIPattern;
  window: string;
  name: string;
  title: string;
  parentColumns: string[];
  displayLogicExpression?: string;
  displayLogic?: string;
  id: string;
  table: string;
  entityName: string;
  fields: Record<string, Field>;
  tabLevel: number;
  _identifier: string;
  records: Record<string, never>;
  hqlfilterclause: string;
  filterName?: string;
  /**
   * Classic text over a grid filtered by the default filter of the tab ("This grid is filtered using an
   * implicit filter ..."), built by the metadata adapter as `OBViewGridComponent.getFilterName`. May hold
   * formatting HTML (`<i>`); empty when the tab has no implicit or transactional filter.
   */
  implicitFilterMessage?: string;
  hqlwhereclause: string;
  sQLWhereClause: string;
  hqlorderbyclause?: string;
  sQLOrderByClause?: string;
  module: string;
  parentTabId?: string;
  /**
   * The tab's link-to-parent property, as resolved by the backend with the same function the
   * classic UI uses (`ApplicationUtils.getParentProperty`). An **empty string is a real answer**:
   * the tab has no link column to its parent and must be filtered by its `hqlwhereclause` alone.
   * Absent when the metadata backend predates this key — see `resolveParentFieldName`.
   */
  parentProperty?: string;
  /** Classic default sort property (`OBViewGridComponent.getSortField`) when the tab has no order-by clause. */
  defaultSortField?: string;
  /** `AD_Tab.IsAccountingTab`: hidden unless the `ShowAcct` preference is Y, as in classic `addChildView`. */
  accountingTab?: boolean;
  /** `AD_Tab.IsTranslationTab`: hidden unless the `ShowTrl` preference is Y, as in classic `addChildView`. */
  translationTab?: boolean;
  table$_identifier?: string;
  window$_identifier?: string;
  tableTree?: boolean | string;
  hasTree?: boolean;
  tableId?: string;
  tableTreeId?: string;
  treeStructure?: string;
  /** Datasource serving the tree nodes; emitted by the metadata adapter for tabs with a table tree. */
  treeDatasourceId?: string;
  isReadOnlyTree?: boolean;
  showTreeNodeIcons?: boolean;
  hqlWhereClauseForRootNodes?: string;
  obuiappShowCloneButton?: boolean;
  /** Whether the table of the tab allows deleting records (`AD_Table.IsDeletableRecords`); absent means yes. */
  deletableRecords?: boolean;
  obuiappCloneChildren?: boolean;
  /**
   * Mirrors AD_Tab.EM_OBUIAPP_CAN_ADD. When true, the P&E grid for this tab shows
   * an "Add row" button that opens an inline-editable new row (same rule as the
   * classic UI in OBViewTab#isAllowAdd()).
   */
  obuiappCanAdd?: boolean;
  /**
   * Whether the tab's table is marked as Fully Audited (`AD_Table.isFullyAudited`).
   * Gates the Audit Trail toolbar button, same rule as the classic UI in
   * OBViewTab#getIconButtons().
   */
  tableFullyAudited?: boolean;
  /**
   * Whether the tab's grid may show summary functions (the summary row), with the classic rule
   * (OBViewGridComponent#getAllowSummaryFunctions): never for HQL or datasource based tables, otherwise as the
   * tab or system grid configuration says, allowed by default. Absent from older backends: treated as allowed.
   */
  allowSummaryFunctions?: boolean;
  /**
   * Mirrors AD_Tab.EM_OBUIAPP_CAN_DELETE. When true, the P&E grid shows a
   * per-row trash icon that removes the row from the local grid buffer
   * (no backend call) — matches classic UI behavior for tabs like APRM GL Items.
   */
  obuiappCanDelete?: boolean;
  /**
   * Mirrors AD_Tab.EM_OBUIAPP_SHOW_SELECT. When false, the grid hides the
   * row-selection checkbox column (e.g. GL Items, where the backend reads
   * `_allRows` and selection has no semantic meaning).
   */
  obuiappShowSelect?: boolean;
  /** "M" = multiple (default), "S" = single, "N" = none */
  obuiappSelectionType?: "M" | "S" | "N" | null;
  process?: string;
  process$_identifier?: string;
  /** Print / Email configuration; `null` when the tab has no print process (AD_Tab.AD_Process_ID). */
  printConfig?: TabPrintConfig | null;
  disableParentKeyProperty?: boolean;
  defaultEditMode?: boolean;
  auxiliaryInputs?: AuxiliaryInput[];
  /** AD_Tab.HELP, translated (FULL_TRANSLATABLE). Always present on the wire, null when empty. */
  helpComment?: string | null;
  /** AD_Tab column position — used to order tabs the same way Classic's Help view does. */
  sequenceNumber?: number;
  /** AD_Tab.ISACTIVE — inactive tabs are excluded from Classic's Help view. */
  active?: boolean;
}

export interface WindowMetadata {
  id: string;
  name: string;
  superClass?: string;
  properties: WindowMetadataProperties;
  tabs: Tab[];
  window$_identifier: string;
  windowType?: string;
  /** AD_Window.HELP, translated (FULL_TRANSLATABLE). Always present on the wire, null when empty. */
  helpComment?: string | null;
  /**
   * `true` when the current role has an active AD_Window_Access record for this window, `false`
   * when the ERP served it through its implicit read-only fallback. Optional because older
   * backends (and metadata cached before the flag existed) omit it — `undefined` means "unknown",
   * never "denied".
   */
  isWindowAccessible?: boolean;
}

export interface RecordPayload extends Record<string, string> {
  _entity_name: string;
}

export interface Menu {
  _identifier?: string;
  _entityName?: string;
  $ref?: string;
  recordTime?: number;
  children?: Menu[];
  icon?: string | null;
  id: string;
  name: string;
  windowId?: string;
  windowType?: `${WindowType}`;
  recordId?: string;
  tableId?: string;
  window?: Window | null;
  type?: string;
  action?: Action[keyof Action] | null;
  isSearchResult?: boolean;
  path?: string[];
  fullPath?: string;
  processUrl?: string;
  isModalProcess?: boolean;
  formId?: string;
  formUrl?: string;
  processId?: string;
  processDefinitionId?: string;
  description?: string;
  viewId?: string;
  /** Target URL of an External (external link) entry. */
  url?: string | null;
  /** External entries only: true opens the URL in a new browser tab, false inside the app. */
  openLinkInBrowser?: boolean;
}

export enum Action {
  OBUIAPPOpenView = "OBUIAPP_OpenView",
  OBUIAPPProcess = "OBUIAPP_Process",
  L = "L",
  P = "P",
  R = "R",
  W = "W",
  X = "X",
}

export interface Window {
  _identifier: string;
  _entityName: string;
  $ref: string;
  recordTime: number;
  id: string;
  name: string;
  windowType: keyof typeof WindowType;
}

export enum WindowType {
  M = "M",
  Q = "Q",
  T = "T",
  PICK_AND_EXECUTE = "OBUIAPP_PickAndExecute",
}

export interface LoginResponse {
  token: string;
}

export interface ISession extends Record<string, string | number | boolean | null> {}

export interface User {
  id: string;
  name: string;
  username: string;
  image: string;
  defaultRole: string;
  defaultWarehouse: string;
  defaultWarehouse$_identifier: string;
  defaultClient: string;
  client$_identifier: string;
  defaultLanguage: string;
  defaultLanguage$_identifier: string;
  defaultOrganization: string;
  defaultOrganization$_identifier: string;
  defaultRole$_identifier: string;
}

export interface SessionResponse {
  user: User;
  currentRole: CurrentRole;
  currentOrganization: CurrentOrganization;
  currentClient: CurrentClient;
  currentWarehouse?: CurrentWarehouse;
  roles: RoleList;
  /**
   * Language code the backend actually answers in (e.g. `en_US`), resolved by the ERP context from
   * the user, the client and finally the system. The user's own default language is optional, so
   * this is the only reliable source for the language of the session.
   */
  currentLanguage: string;
  languages: Languages;
  attributes: { [key: string]: null | string };
  /**
   * True when the user must change their password before being granted access.
   * Computed by the backend, either from the administrator flag on the user record
   * or from the client's password validity window.
   */
  passwordExpired: boolean;
}

export type RoleList = {
  id: string;
  name: string;
  organizations: Organization[];
  client: string;
}[];

export interface Organization {
  id: string;
  name: string;
  warehouses: Warehouse[];
}

export interface Warehouse {
  id: string;
  name: string;
}

export interface CurrentClient {
  _identifier: string;
  _entityName: string;
  $ref: string;
  id: string;
  organization: string;
  organization$_identifier: string;
  active: boolean;
  creationDate: Date;
  createdBy: string;
  createdBy$_identifier: string;
  updated: Date;
  updatedBy: string;
  updatedBy$_identifier: string;
  searchKey: string;
  name: string;
  description: string;
  mailHost: null;
  requestEmail: null;
  requestUser: null;
  requestUserPassword: null;
  requestFolder: null;
  language: null;
  multilingualDocuments: boolean;
  sMTPAuthentification: boolean;
  currency: string;
  currency$_identifier: string;
  acctdimCentrallyMaintained: boolean;
  projectAcctdimIsenable: boolean;
  projectAcctdimHeader: boolean;
  projectAcctdimLines: boolean;
  projectAcctdimBreakdown: boolean;
  bpartnerAcctdimIsenable: boolean;
  bpartnerAcctdimHeader: boolean;
  bpartnerAcctdimLines: boolean;
  bpartnerAcctdimBreakdown: boolean;
  productAcctdimIsenable: boolean;
  productAcctdimHeader: boolean;
  productAcctdimLines: boolean;
  productAcctdimBreakdown: boolean;
  costcenterAcctdimHeader: boolean;
  costcenterAcctdimLines: boolean;
  costcenterAcctdimBreakdown: boolean;
  user1AcctdimIsenable: boolean;
  user1AcctdimHeader: boolean;
  user1AcctdimLines: boolean;
  user1AcctdimBreakdown: boolean;
  user2AcctdimIsenable: boolean;
  user2AcctdimHeader: boolean;
  user2AcctdimLines: boolean;
  user2AcctdimBreakdown: boolean;
  costcenterAcctdimIsenable: boolean;
  orgAcctdimIsenable: boolean;
  orgAcctdimHeader: boolean;
  orgAcctdimLines: boolean;
  orgAcctdimBreakdown: boolean;
  daysToPasswordExpiration: number;
  recordTime: number;
}

export interface CurrentOrganization {
  _identifier: string;
  _entityName: string;
  $ref: string;
  id: string;
  client: string;
  client$_identifier: string;
  active: boolean;
  creationDate: Date;
  createdBy: string;
  createdBy$_identifier: string;
  updated: Date;
  updatedBy: string;
  updatedBy$_identifier: string;
  searchKey: string;
  name: string;
  description: null;
  summaryLevel: boolean;
  organizationType: string;
  organizationType$_identifier: string;
  allowPeriodControl: boolean;
  calendar: null;
  ready: boolean;
  socialName: null;
  currency: null;
  generalLedger: null;
  aPRMGlitem: null;
  periodControlAllowedOrganization: string;
  periodControlAllowedOrganization$_identifier: string;
  calendarOwnerOrganization: string;
  calendarOwnerOrganization$_identifier: string;
  legalEntityOrganization: string;
  legalEntityOrganization$_identifier: string;
  inheritedCalendar: string;
  inheritedCalendar$_identifier: string;
  businessUnitOrganization: null;
  extbpEnabled: boolean;
  extbpConfig: null;
  recordTime: number;
}

export interface CurrentRole {
  _identifier: string;
  _entityName: string;
  $ref: string;
  id: string;
  client: string;
  client$_identifier: string;
  organization: string;
  organization$_identifier: string;
  active: boolean;
  creationDate: Date;
  createdBy: string;
  createdBy$_identifier: string;
  updated: Date;
  name: string;
  updatedBy: string;
  updatedBy$_identifier: string;
  description: string;
  userLevel: string;
  currency: null;
  approvalAmount: number;
  primaryTreeMenu: null;
  manual: boolean;
  processNow: boolean;
  clientAdmin: boolean;
  advanced: boolean;
  isrestrictbackend: boolean;
  forPortalUsers: boolean;
  portalAdmin: boolean;
  isWebServiceEnabled: boolean;
  template: boolean;
  recalculatePermissions: null;
  recordTime: number;
}

export interface CurrentWarehouse {
  _identifier: string;
  _entityName: string;
  $ref: string;
  id: string;
  client: string;
  client$_identifier: string;
  organization: string;
  organization$_identifier: string;
  active: boolean;
  creationDate: Date;
  createdBy: string;
  createdBy$_identifier: string;
  updated: Date;
  updatedBy: string;
  updatedBy$_identifier: string;
  searchKey: string;
  name: string;
  description: null;
  locationAddress: string;
  locationAddress$_identifier: string;
  storageBinSeparator: string;
  shipmentVehicle: boolean;
  shipperCode: null;
  fromDocumentNo: null;
  toDocumentNo: null;
  returnlocator: string;
  returnlocator$_identifier: string;
  warehouseRule: null;
  allocated: boolean;
  recordTime: number;
}

export interface Languages {
  [key: string]: {
    id: string;
    name: string;
    language: string;
  };
}

export interface User {
  _identifier: string;
  _entityName: string;
  $ref: string;
  id: string;
  client: string;
  client$_identifier: string;
  organization: string;
  organization$_identifier: string;
  active: boolean;
  creationDate: Date;
  createdBy: string;
  createdBy$_identifier: string;
  updated: Date;
  updatedBy: string;
  updatedBy$_identifier: string;
  name: string;
  description: null;
  password: string;
  email: null;
  supervisor: null;
  businessPartner: null;
  processNow: null;
  emailServerUsername: string;
  emailServerPassword: null;
  partnerAddress: null;
  greeting: null;
  position: null;
  comments: null;
  phone: null;
  alternativePhone: null;
  fax: null;
  lastContactDate: null;
  lastContactResult: null;
  birthday: null;
  trxOrganization: null;
  firstName: string;
  lastName: null;
  username: string;
  defaultClient: string;
  defaultLanguage: string;
  defaultOrganization: string;
  defaultRole: string;
  defaultRole$_identifier: string;
  defaultWarehouse: string;
  locked: boolean;
  image: string;
  grantPortalAccess: boolean;
  lastPasswordUpdate: Date;
  isPasswordExpired: boolean;
  commercialauth: boolean;
  viasms: boolean;
  viaemail: boolean;
  smfswsDefaultWsRole: null;
  recordTime: number;
}

export interface DefaultConfiguration {
  language?: string;
  client?: string;
  organization?: string;
  defaultRole?: string;
  defaultWarehouse?: string;
}

export interface Role {
  id: string;
  name: string;
  orgList: Array<{
    id: string;
    name: string;
    warehouseList: Array<{
      id: string;
      name: string;
    }>;
  }>;
}

export interface ProfileInfo {
  name: string;
  email: string;
  image: string;
}

export interface Warehouse {
  id: string;
  name: string;
}

interface ToolbarWindow {
  id: string;
  name: string;
}

export interface ToolbarButton {
  id: string;
  name: string;
  action: string;
  enabled: boolean;
  visible: boolean;
  icon: string;
  seqno: number;
  description: string;
  etmetaActionHandler: string;
  nameKey: string;
  buttonType: string;
  section: string;
  windows: ToolbarWindow[];
}

export interface ToolbarMetadata {
  buttons: ToolbarButton[];
  isNew: boolean;
  gridId: string | null;
  action: string;
}

export interface FieldInfo {
  fieldGroup$_identifier?: string;
}

export interface BaseFieldDefinition<T> {
  value: T;
  type: FieldType;
  label: string;
  name: string;
  section?: string;
  required?: boolean;
  initialValue?: T;
  readOnlyState?: ReadOnlyState;
  original: {
    referencedEntity: string;
    referencedWindowId: string;
    referencedTabId: string;
    fieldName: string;
  } & Field;
}

export type SelectOption = { id: string; title: string; value: string };
export type FieldDefinition =
  | BaseFieldDefinition<string>
  | BaseFieldDefinition<number>
  | BaseFieldDefinition<boolean>
  | BaseFieldDefinition<Date>
  | BaseFieldDefinition<string[]>
  | BaseFieldDefinition<SelectOption>;

type EntityKey = string;
export type EntityValue = string | number | boolean | symbol | null;

export interface EntityData {
  [key: EntityKey]: EntityValue;
}

export enum FormMode {
  NEW = "NEW",
  EDIT = "EDIT",
}

// New independent mode for session operations
export const SessionMode = {
  SETSESSION: "SETSESSION",
} as const;

export type SessionModeType = (typeof SessionMode)[keyof typeof SessionMode];

export interface FormInitializationParams {
  tab: Tab;
  mode: FormMode;
  recordId?: string;
}

export interface FormInitializationResponse {
  columnValues: Record<
    string,
    {
      value: string;
      classicValue?: string;
      identifier?: string;
      entries?: Array<{ id: string; _identifier: string }>;
    }
  >;
  auxiliaryInputValues: Record<string, { value: string; classicValue?: string }>;
  sessionAttributes: Record<string, string>;
  dynamicCols: string[];
  attachmentExists: boolean;
  noteCount: number;
  attachmentCount?: number;
  _readOnly?: boolean;
  calloutMessages?: Array<{ text: string; severity: string }>;
}

export interface ProcessBindings {
  onLoad: (
    process: ProcessDefinition,
    context: { selectedRecords: Record<string, EntityData>; tabId: string }
    // biome-ignore lint/suspicious/noExplicitAny: <explanation>
  ) => Promise<any>;
  onProcess: (
    process: ProcessDefinition,
    // biome-ignore lint/suspicious/noExplicitAny: <explanation>
    params: { recordIds: string[]; windowId: string; entityName: string; buttonValue: any; [param: string]: unknown }
    // biome-ignore lint/suspicious/noExplicitAny: <explanation>
  ) => Promise<any>;
  metadata: Record<string, unknown>;
}

export interface ProcessInfo {
  loadFunction: string;
  searchKey: string;
  clientSideValidation: string;
  _entityName: string;
  id: string;
  name: string;
  javaClassName: string;
  parameters: Array<{
    defaultValue: string;
    id: string;
    name: string;
  }>;
}

export type ListOption = { id: string; label: string; value: string; active?: boolean };

export type ProcessParameter = {
  defaultValue: string;
  mandatory: boolean;
  id: string;
  name: string;
  refList: Array<ListOption>;
  readOnlyLogicExpression?: string;
  /** Display logic as rewritten by the server (`DynamicExpressionParser`), e.g. with `@ACCT_DIMENSION_DISPLAY@` expanded. */
  displayLogicExpression?: string;
  reference: string;
  window?: WindowMetadata; // This type is for process that have defined a window reference
  selector?: SelectorInfo;
  /**
   * When true, the field group (subsection) starts collapsed in the process modal.
   * When false or undefined, the field group starts expanded.
   */
  fieldGroupCollapsed?: boolean;
  // Parameter-level hook bodies migrated from the classic OBUIAPP_Parameter
  // columns (em_etmeta_on_parameter_change / em_etmeta_on_grid_load). Both are
  // nullable in the DB and emitted as JSON null when unset. onParameterChange
  // binds to the parameter's value-change event; onGridLoad binds to an embedded
  // grid parameter's data-arrived event.
  etmetaOnParameterChange?: string | null;
  etmetaOnGridLoad?: string | null;
  /**
   * Classic function names of the same hooks (OBUIAPP_Parameter.OnChangeFunction / OnGridLoadFunction),
   * e.g. `OB.ETRVS.OnChange.organizationOnChange`. Used when the etmeta body is empty: the name is resolved
   * against the extension scripts delivered by the modules (see `fetchUiExtensions`).
   */
  onChangeFunction?: string | null;
  onGridLoadFunction?: string | null;
  /** Sequence number from AD_PROCESS_PARA.seqno — used for ordering the parameter popup fields. */
  sequenceNumber?: number;
  /** DB column name from AD_PROCESS_PARA.dbcolumnname. */
  dBColumnName: string;
  /** Field group ID from AD_Fieldgroup_ID — used for visual grouping of parameters. */
  fieldGroup?: string;
  /** Field group display name. */
  fieldGroup$_identifier?: string;
} & Record<string, string>;

export interface SelectorInfo extends Record<string, unknown> {
  datasourceName?: string;
  response?: Array<{ id: string; name: string; [key: string]: unknown }>;
}

export type ProcessParameters = Record<string, ProcessParameter>;

export interface ProcessDefinition extends Record<string, unknown> {
  id: string;
  name: string;
  description?: string;
  /** Process Help text (AD_Process.Help / OBUIAPP_Process help). Report and
   *  Process popups display this instead of `description`, mirroring classic. */
  helpComment?: string;
  javaClassName: string;
  parameters: ProcessParameters;
  // Lifecycle hook bodies migrated from the classic OBUIAPP_Process columns
  // (em_etmeta_onload / em_etmeta_onprocess / em_etmeta_on_refresh) plus the
  // shared module body (em_etmeta_payscript_logic). All four are nullable in
  // the DB and emitted as JSON null when unset.
  etmetaOnload: string | null;
  etmetaOnprocess: string | null;
  etmetaOnRefresh: string | null;
  etmetaPayscriptLogic: string | null;
  /**
   * Classic function names of the same hooks (OBUIAPP_Process.ON_Load_Function / Clientsidevalidation /
   * ON_Refresh_Function), e.g. `OB.APRM.MatchStatement.onLoad`. Used when the etmeta body is empty: the name is
   * resolved against the extension scripts delivered by the modules (see `fetchUiExtensions`).
   */
  loadFunction?: string | null;
  clientSideValidation?: string | null;
  refreshFunction?: string | null;
  /** Whether the process renders its own custom UI component (built from the
   *  schema returned by its onLoad) instead of the standard parameter form. The
   *  converter may emit it as boolean or as the legacy `"Y"`/`"N"` string. */
  etmetaCustomComponent?: boolean | "Y" | "N";
  /** Pick and Execute discriminator emitted by the metadata converter. Most
   *  process definitions omit it; only P&E seeds set it to `OBUIAPP_PickAndExecute`. */
  uIPattern?: UIPattern | string;
  /** Whether the embedded grid accepts more than one selected row. The
   *  converter may emit it as boolean or as the legacy `"Y"`/`"N"` string. */
  isMultiRecord?: boolean | "Y" | "N";
  /** Report export flags emitted by the metadata backend when uIPattern is "OBUIAPP_Report". */
  report?: {
    id: string;
    pdfExport: boolean;
    xlsExport: boolean;
    htmlExport: boolean;
  };
}

export interface Labels {
  [key: string]: string;
}

export interface CreateLocationRequest {
  address1: string;
  address2?: string;
  postal?: string;
  city: string;
  countryId: string;
  regionId?: string;
  [key: string]: unknown;
}

export interface LocationResponse {
  id: string;
  _identifier: string;
  address1: string;
  address2?: string;
  postal?: string;
  city: string;
  countryId: string;
  regionId?: string;
}

export interface LocationApiResponse {
  success: boolean;
  data: LocationResponse;
}

export interface LocationErrorResponse {
  success: false;
  error: string;
  status: number;
}

export interface LinkedItemCategory {
  adTabId: string;
  adWindowId: string;
  columnName: string;
  fullElementName: string;
  tableName: string;
  total: string;
}

export interface LinkedItem {
  adMenuName: string;
  adTabId: string;
  adWindowId: string;
  id: string;
  name: string;
}

export interface LinkedItemsResponse {
  usedByLinkData: LinkedItemCategory[] | LinkedItem[];
}

export interface FetchCategoriesParams {
  windowId: string;
  entityName: string;
  recordId: string;
}

export interface FetchLinkedItemsParams {
  windowId: string;
  entityName: string;
  recordId: string;
  adTabId: string;
  tableName: string;
  columnName: string;
}

export interface Note {
  id: string;
  note: string;
  createdBy: string;
  createdBy$_identifier: string;
  creationDate: string;
}

export interface FetchNoteCountParams {
  windowId: string;
  tabId: string;
  recordId: string;
}

export interface FetchNotesParams {
  tableId: string;
  recordId: string;
}

export interface CreateNoteParams {
  recordId: string;
  tableId: string;
  content: string;
}

// Attachment types
export interface Attachment {
  id: string;
  name: string;
  description?: string;
  createdBy: string;
  createdBy$_identifier: string;
  creationDate: string;
  fileSize?: number;
  mimeType?: string;
}

export interface FetchAttachmentsParams {
  tabId: string;
  recordId: string;
}

export interface CreateAttachmentParams {
  recordId: string;
  tabId: string;
  file: File;
  description?: string;
  inpDocumentOrg: string;
}

export interface EditAttachmentParams {
  attachmentId: string;
  tabId: string;
  recordId: string;
  description: string;
}

export interface DeleteAttachmentParams {
  attachmentId?: string;
  tabId: string;
  recordId: string;
}

export interface DownloadAttachmentParams {
  attachmentId: string;
  tabId: string;
  recordId: string;
}

export interface DownloadAllAttachmentsParams {
  tabId: string;
  recordId: string;
}

// Response structure for success/failure
export interface DatasourceResponse {
  response: {
    data?: Note;
    status: number;
    error?: { message: string };
  };
}
