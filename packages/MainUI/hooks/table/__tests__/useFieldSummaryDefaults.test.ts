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
import type { Tab } from "@workspaceui/api-client/src/api/types";
import { useFieldSummaryDefaults } from "../useFieldSummaryDefaults";

const tab = (allowSummaryFunctions?: boolean) =>
  ({
    allowSummaryFunctions,
    fields: { taxAmount: { name: "Tax Amount", obuiappSummaryfn: "sum" } },
  }) as unknown as Tab;

describe("useFieldSummaryDefaults", () => {
  it("gives the dictionary summary functions of the tab and keeps them stable across renders", () => {
    const current = tab(true);
    const { result, rerender } = renderHook(({ value }) => useFieldSummaryDefaults(value), {
      initialProps: { value: current },
    });
    const first = result.current;

    rerender({ value: current });

    expect(first).toEqual({ "Tax Amount": "sum" });
    expect(result.current).toBe(first);
  });

  it("gives none for a tab that does not allow summary functions, or without a tab", () => {
    expect(renderHook(() => useFieldSummaryDefaults(tab(false))).result.current).toEqual({});
    expect(renderHook(() => useFieldSummaryDefaults(undefined)).result.current).toEqual({});
  });
});
