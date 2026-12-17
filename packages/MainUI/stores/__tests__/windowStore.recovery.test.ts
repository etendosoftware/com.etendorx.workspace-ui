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

import type { WindowState } from "@/utils/window/constants";
import { createRecoveryWindowState } from "@/utils/window/utils";
import { useWindowStore } from "../windowStore";

const ORDER_WINDOW = "143_1";
const INVOICE_WINDOW = "167_1";
const NEW_ORDER_WINDOW = "143_2";

const recovered = (windowIdentifier: string, isActive = false): WindowState => ({
  ...createRecoveryWindowState({ windowIdentifier, hasRecoveryData: false }),
  title: "Recovered",
  isActive,
});

const recover = (...windows: WindowState[]) => useWindowStore.getState()._initFromRecoveredWindows(windows);

const shownWindows = () =>
  Object.values(useWindowStore.getState().windows)
    .filter(({ isActive }) => isActive)
    .map(({ windowIdentifier }) => windowIdentifier);

beforeEach(() => useWindowStore.getState().cleanState());

describe("windowStore _initFromRecoveredWindows", () => {
  it("shows the last window when the page loads", () => {
    recover(recovered(ORDER_WINDOW), recovered(INVOICE_WINDOW, true));

    expect(shownWindows()).toEqual([INVOICE_WINDOW]);
  });

  it("shows the window that takes the place of another one, also when its tab is not the last", () => {
    recover(recovered(ORDER_WINDOW), recovered(INVOICE_WINDOW, true));
    recover(recovered(NEW_ORDER_WINDOW), recovered(INVOICE_WINDOW, true));

    expect(Object.keys(useWindowStore.getState().windows)).toEqual([NEW_ORDER_WINDOW, INVOICE_WINDOW]);
    expect(shownWindows()).toEqual([NEW_ORDER_WINDOW]);
  });

  it("keeps the state of the windows already open", () => {
    useWindowStore.getState().setWindowActive({ windowIdentifier: INVOICE_WINDOW, windowData: { title: "Invoice" } });
    recover(recovered(INVOICE_WINDOW), recovered(NEW_ORDER_WINDOW, true));

    expect(useWindowStore.getState().windows[INVOICE_WINDOW].title).toBe("Invoice");
    expect(shownWindows()).toEqual([NEW_ORDER_WINDOW]);
  });
});
