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

import type { ProcessDefinitionButton } from "@/components/ProcessModal/types";
import { useMenuProcessModalStore } from "../menuProcessModalStore";
import { PROCESS_TYPES } from "@/utils/processes/definition/constants";

const button = { id: "MENU_ID", processId: "PD1" } as unknown as ProcessDefinitionButton;

describe("menuProcessModalStore (ETC-85)", () => {
  beforeEach(() => useMenuProcessModalStore.setState({ isOpen: false, button: null, processType: "" }));

  it("starts closed, without process", () => {
    expect(useMenuProcessModalStore.getState()).toMatchObject({ isOpen: false, button: null, processType: "" });
  });

  it("opens the modal for the given process and mode", () => {
    useMenuProcessModalStore.getState().open(button, PROCESS_TYPES.REPORT_AND_PROCESS);

    expect(useMenuProcessModalStore.getState()).toMatchObject({
      isOpen: true,
      button,
      processType: PROCESS_TYPES.REPORT_AND_PROCESS,
    });
  });

  it("closes the modal, dropping the process but keeping its mode", () => {
    useMenuProcessModalStore.getState().open(button, PROCESS_TYPES.PROCESS_DEFINITION);

    useMenuProcessModalStore.getState().close();

    expect(useMenuProcessModalStore.getState()).toMatchObject({
      isOpen: false,
      button: null,
      processType: PROCESS_TYPES.PROCESS_DEFINITION,
    });
  });
});
