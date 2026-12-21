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

import { renderHook } from "@testing-library/react";
import { MRT_Localization_EN } from "material-react-table/locales/en";
import { useTableLocalization } from "../useTableLocalization";

const translate = jest.fn((key: string) => `T:${key}`);
jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: translate }) }));

describe("useTableLocalization", () => {
  it("asks for every text of the table library through the translation function", () => {
    const { result } = renderHook(() => useTableLocalization());

    const byName = (a: string, b: string) => a.localeCompare(b);
    expect(Object.keys(result.current).sort(byName)).toEqual(Object.keys(MRT_Localization_EN).sort(byName));
    expect(result.current.toggleFullScreen).toBe("T:table.mrt.toggleFullScreen");
    expect(result.current.sortByColumnDesc).toBe("T:table.mrt.sortByColumnDesc");
  });
});
