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

import { createContext, useContext } from "react";
import type { Menu } from "@workspaceui/api-client/src/api/types";

export interface FavoritesDrawerContextType {
  isFavorite: (windowId: string) => boolean;
  toggle: (item: Menu) => void;
  /** Title of the star of a window that is not a favorite; the English text when the provider gives none. */
  addLabel?: string;
  /** Title of the star of a favorite window; the English text when the provider gives none. */
  removeLabel?: string;
}

export const FavoritesDrawerContext = createContext<FavoritesDrawerContextType | undefined>(undefined);

export function useFavoritesDrawer(): FavoritesDrawerContextType | undefined {
  return useContext(FavoritesDrawerContext);
}
