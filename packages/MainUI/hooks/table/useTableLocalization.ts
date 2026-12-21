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

import { useMemo } from "react";
import type { MRT_Localization } from "material-react-table";
import enCatalog from "@workspaceui/componentlibrary/src/locales/en";
import { useTranslation } from "@/hooks/useTranslation";
import type { TranslationKeys } from "@/hooks/types";

/**
 * The texts of the table library (button names for screen readers, filter modes, sorting, paging...) in the language
 * of the user. Each one is the message `ETMETA_table_mrt_<name>`: Classic's translation when Classic has the same text,
 * the one of the translation module otherwise, and the base text in English when there is none.
 */
export const useTableLocalization = (): Partial<MRT_Localization> => {
  const { t } = useTranslation();

  return useMemo(() => {
    const names = Object.keys(enCatalog.table.mrt) as Array<keyof typeof enCatalog.table.mrt>;
    return Object.fromEntries(names.map((name) => [name, t(`table.mrt.${name}` as TranslationKeys)]));
  }, [t]);
};
