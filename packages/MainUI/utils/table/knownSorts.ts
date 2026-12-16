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

/** A field of a tab, as far as sorting needs it. */
interface SortableField {
  name?: string;
  hqlName?: string;
}

/** A sorted column: the id of the column and the direction. */
interface SortLike {
  id: string;
  desc: boolean;
}

// A property of the datasource starts in lower case and has no spaces; the name of a column is a text of a language
const looksLikeProperty = (id: string): boolean => /^[a-z_]/.test(id) && !/\s/.test(id);

/**
 * Keeps the sorts whose column exists in the tab. The id of a column is the name of its field, which has a text of
 * each language, so a sort saved in a language ("Button Name") does not match in another one ("Name"). Sending that
 * id to the datasource, which sorts by properties, makes the whole request fail, so the sort is dropped instead.
 *
 * @param sorts the sorted columns, by column id
 * @param fields the fields of the tab
 */
export const keepKnownSorts = <T extends SortLike>(sorts: readonly T[], fields: readonly SortableField[]): T[] =>
  sorts.filter(
    (sort) =>
      looksLikeProperty(sort.id) || fields.some((field) => field.name === sort.id || field.hqlName === sort.id)
  );
