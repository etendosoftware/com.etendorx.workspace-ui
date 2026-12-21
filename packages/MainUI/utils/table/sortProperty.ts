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

import { isEntityReference } from "@workspaceui/api-client/src/utils/metadata";
import type { Field } from "@workspaceui/api-client/src/api/types";
import { getFieldReference } from "@/utils";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import { IDENTIFIER_SUFFIX } from "@/utils/table/grouping";

/** Whether the field shows the name of another record, as the classic `fkField` grid columns. */
const isReferenceField = (field: Field): boolean => {
  const reference = field.column?.reference;
  return reference === FIELD_REFERENCE_CODES.PATTRIBUTE.id || isEntityReference(getFieldReference(reference));
};

/**
 * Property the datasource sorts a grid column by. As classic, a reference is sorted by the name the grid
 * shows (`<property>$_identifier`): the property alone would sort it by the internal id of the record.
 *
 * @param fields - Fields of the tab
 * @param columnId - Id of the sorted column (the field name), or a property without a grid field
 */
export const resolveSortProperty = (fields: readonly Field[], columnId: string): string => {
  const field = fields.find((candidate) => candidate.name === columnId);
  if (!field?.hqlName) {
    return columnId;
  }
  return isReferenceField(field) ? `${field.hqlName}${IDENTIFIER_SUFFIX}` : field.hqlName;
};
