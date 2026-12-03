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
 * The script API the New UI offers to process scripts, readable by the migration tooling (which never loads the
 * application). A test keeps it equal to the live members of the real proxies and of the `OB` shim.
 */

import { SUPPORTED_ISC_MEMBERS } from "../iscSupport";

/** The objects a Classic script reaches the API through. */
export type ApiReceiver = "view" | "form" | "item" | "grid" | "isc";

/** Live members of the proxies and paths of the `OB` shim (`OB.<namespace>[.<member>[.<member>]]`). */
export const SUPPORTED_APIS = {
  view: [
    "activeView",
    "callerField",
    "cancelButton",
    "executeProcess",
    "fireOnPause",
    "getContextInfo",
    "getSelection",
    "getView",
    "handleButtonsStatus",
    "handleReadOnlyLogic",
    "hookData",
    "messageBar",
    "okButton",
    "openDynamicForm",
    "openProcess",
    "parentElement",
    "parentWindow",
    "popupButtons",
    "processDefinition",
    "refresh",
    "selectAllRecords",
    "sourceView",
    "standardWindow",
    "theForm",
    "windowId",
  ],
  form: [
    "addField",
    "focusInItem",
    "getField",
    "getFields",
    "getItem",
    "getValues",
    "hideItem",
    "markForRedraw",
    "paramWindow",
    "redraw",
    "removeField",
    "values",
  ],
  item: [
    "canvas",
    "clearValue",
    "getFirstOptionValue",
    "getValue",
    "getValueMap",
    "hide",
    "isVisible",
    "name",
    "paramId",
    "redraw",
    "setDisabled",
    "setRequired",
    "setTitle",
    "setValue",
    "setValueFromRecord",
    "setValueMap",
    "setValueProgrammatically",
    "show",
    "title",
    "valueMap",
  ],
  grid: [
    "addSelectedIDsToCriteria",
    "data",
    "dataArrived",
    "deselectAllRecords",
    "deselectRecord",
    "fetchData",
    "fireOnPause",
    "getCriteria",
    "getData",
    "getEditValues",
    "getEditedCell",
    "getEditedRecord",
    "getFieldByColumnName",
    "getRecord",
    "getRecordIndex",
    "getSelectedRecords",
    "getTotalRows",
    "hide",
    "invalidateCache",
    "onRecordChange",
    "onSelectionToggle",
    "recordChange",
    "selectRecord",
    "selectSingleRecord",
    "selectionChanged",
    "setColumnOnChange",
    "setColumnValidator",
    "setEditValue",
    "setRecordComponent",
    "setRowActions",
    "show",
    "userSelectAllRecords",
  ],
  isc: SUPPORTED_ISC_MEMBERS,
  OB: [
    "OB.PropertyStore",
    "OB.PropertyStore.get",
    "OB.PropertyStore.set",
    "OB.I18N",
    "OB.I18N.getLabel",
    "OB.I18N.getLabelFromServer",
    "OB.Format",
    "OB.Format.defaultDecimalSymbol",
    "OB.Format.defaultGroupingSymbol",
    "OB.Format.defaultGroupingSize",
    "OB.Format.defaultNumericMask",
    "OB.Utilities",
    "OB.Utilities.Number",
    "OB.Utilities.Number.JSToOBMasked",
    "OB.Utilities.Action",
    "OB.Utilities.Action.set",
    "OB.Utilities.Action.execute",
    "OB.Utilities.Action.executeJSON",
    "OB.Utilities.generateRandomString",
    "OB.Styles",
    "OB.Styles.MessageBar",
    "OB.Styles.MessageBar.leftMsgContainerStyle",
    "OB.Styles.MessageBar.rightMsgContainerStyle",
    "OB.Styles.MessageBar.rightMsgTextStyle",
    "OB.Constants",
    "OB.Constants.FIELDSEPARATOR",
    "OB.Constants.IDENTIFIER",
    "OB.MessageBar",
    "OB.MessageBar.TYPE_INFO",
    "OB.MessageBar.TYPE_SUCCESS",
    "OB.MessageBar.TYPE_WARNING",
    "OB.MessageBar.TYPE_ERROR",
    "OB.TestRegistry",
    "OB.TestRegistry.register",
    "OB.RemoteCallManager",
    "OB.RemoteCallManager.call",
    "OB.Datasource",
    "OB.Datasource.create",
    "OB.User",
    "OB.User.id",
    "OB.User.name",
    "OB.User.userName",
    "OB.OnChangeRegistry",
    "OB.OnChangeRegistry.register",
    "OB.OnChangeRegistry.getEntries",
    "OB.OnChangeRegistry.hasOnChange",
    "OB.OnChangeRegistry.call",
    "OB.NewUI",
    "OB.NewUI.newUiSignature",
  ],
} as const;

/**
 * Members a hook finds besides the proxy members: the hook data of the view (`view.selectedRecords`,
 * `view.recordIds`, ...), the grid identity and its view, and the cell of a grid column item.
 */
export const HOOK_PROVIDED_APIS: Readonly<Partial<Record<ApiReceiver, readonly string[]>>> = {
  view: [
    "onRefreshFunction",
    "selectedRecords",
    "recordIds",
    "tabId",
    "tableId",
    "parentRecord",
    "buttonValue",
    "_buttonValue",
    "entityName",
    "viewGrid",
  ],
  grid: ["ID", "parameterName", "view"],
  item: ["record", "grid", "view", "rowNum", "columnName"],
};
