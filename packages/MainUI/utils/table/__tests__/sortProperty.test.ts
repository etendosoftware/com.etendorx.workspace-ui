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

import type { Field } from "@workspaceui/api-client/src/api/types";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import { IDENTIFIER_SUFFIX } from "../grouping";
import { resolveSortProperty } from "../sortProperty";

const COLUMN = "Price List Version";
const PROPERTY = "priceListVersion";

const makeFields = (reference: string | undefined, hqlName = PROPERTY): Field[] => [
  { name: COLUMN, hqlName, column: { reference } } as unknown as Field,
];

describe("resolveSortProperty", () => {
  it.each([
    { type: "TableDir", reference: FIELD_REFERENCE_CODES.TABLE_DIR_19.id },
    { type: "Table", reference: FIELD_REFERENCE_CODES.TABLE_DIR_18.id },
    { type: "Search", reference: FIELD_REFERENCE_CODES.SELECT_30.id },
    { type: "Selector", reference: FIELD_REFERENCE_CODES.SELECTOR.id },
    { type: "Tree", reference: FIELD_REFERENCE_CODES.TREE_REFERENCE.id },
    { type: "Attribute", reference: FIELD_REFERENCE_CODES.PATTRIBUTE.id },
  ])("sorts a $type reference by the name it shows", ({ reference }) => {
    expect(resolveSortProperty(makeFields(reference), COLUMN)).toBe(`${PROPERTY}${IDENTIFIER_SUFFIX}`);
  });

  it.each([
    { type: "String", reference: FIELD_REFERENCE_CODES.STRING.id },
    { type: "List", reference: FIELD_REFERENCE_CODES.LIST_17.id },
    { type: "Date", reference: FIELD_REFERENCE_CODES.DATE.id },
    { type: "unknown", reference: undefined },
  ])("sorts a $type column by its property", ({ reference }) => {
    expect(resolveSortProperty(makeFields(reference), COLUMN)).toBe(PROPERTY);
  });

  it("returns the id itself when it has no grid field or the field has no property", () => {
    expect(resolveSortProperty([], PROPERTY)).toBe(PROPERTY);
    expect(resolveSortProperty(makeFields(FIELD_REFERENCE_CODES.TABLE_DIR_19.id, ""), COLUMN)).toBe(COLUMN);
  });
});
