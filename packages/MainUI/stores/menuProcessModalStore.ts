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

import { create } from "zustand";
import type { ProcessDefinitionButton, ProcessType } from "@/components/ProcessModal/types";

/**
 * State of the process modal that menu entries open (Process Definition, Report and Process, Pick and
 * Execute). The modal is hosted once, by the Sidebar, so every place that opens menu entries (the menu,
 * the Home widgets, the recently viewed entries) shares it.
 */
interface MenuProcessModalStore {
  isOpen: boolean;
  button: ProcessDefinitionButton | null;
  processType: ProcessType;
  /** Opens the modal for the given process. */
  open: (button: ProcessDefinitionButton, processType: ProcessType) => void;
  /** Closes the modal; the process type is kept, as the modal keeps its mode while it closes. */
  close: () => void;
}

export const useMenuProcessModalStore = create<MenuProcessModalStore>()((set) => ({
  isOpen: false,
  button: null,
  processType: "",
  open: (button, processType) => set({ isOpen: true, button, processType }),
  close: () => set({ isOpen: false, button: null }),
}));
