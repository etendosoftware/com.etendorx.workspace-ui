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

import { IDENTIFIER_KEY } from "@/utils/columnsConstants";
import { FIELD_SEPARATOR } from "./onChangeRegistry";

/**
 * Classic `OB.Constants`, as Etendo Classic defines them (`application-js.ftl` of
 * `org.openbravo.client.kernel`): names of datasource parameters, separators and result values the scripts compare
 * with (`data.result === OB.Constants.SUCCESS`).
 */
export const OB_CONSTANTS = Object.freeze({
  WINTITLE: "Etendo",
  IDENTIFIER: IDENTIFIER_KEY,
  ID: "id",
  TITLE: "title",
  FIELDSEPARATOR: FIELD_SEPARATOR,
  WHERE_PARAMETER: "_where",
  SQL_WHERE_PARAMETER: "_sqlWhere",
  ORG_PARAMETER: "_org",
  CALCULATE_ORGS: "_calculateOrgs",
  ORDERBY_PARAMETER: "_orderBy",
  SQL_ORDERBY_PARAMETER: "_sqlOrderBy",
  FILTER_PARAMETER: "_filter",
  SQL_FILTER_PARAMETER: "_sqlFilter",
  SORTBY_PARAMETER: "_sortBy",
  OR_EXPRESSION: "_OrExpression",
  TEXT_MATCH_PARAMETER_OVERRIDE: "_textMatchStyleOverride",
  SUCCESS: "success",
  DBL_CLICK_DELAY: 300,
  ERROR: "error",
  IS_PICK_AND_EDIT: "_isPickAndEdit",
  SELECTED_PROPERTIES: "_selectedProperties",
  EXTRA_PROPERTIES: "_extraProperties",
  TREE_DS_DEFAULT_FETCH_LIMIT: 200,
});
