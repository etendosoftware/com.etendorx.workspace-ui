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

import { render, screen } from "@testing-library/react";
import type { MRT_TableInstance } from "material-react-table";
import type { EntityData } from "@workspaceui/api-client/src/api/types";
import { SummaryRow } from "../SummaryRow";
import type { SummaryType } from "../HeaderContextMenu";

const COLUMN_ID = "Tax Amount";

const table = {
  getVisibleLeafColumns: () => [
    { id: COLUMN_ID, getSize: () => 120 },
    { id: "Payment Date", getSize: () => 100 },
  ],
} as unknown as MRT_TableInstance<EntityData>;

const renderRow = (props: Partial<React.ComponentProps<typeof SummaryRow>> = {}) =>
  render(
    <SummaryRow
      table={table}
      summaryState={{ [COLUMN_ID]: "sum" }}
      summaryResult={{ [COLUMN_ID]: 114.32 }}
      isSummaryLoading={false}
      tableContainerRef={{ current: document.createElement("div") }}
      {...props}
      data-testid="SummaryRow__test"
    />
  );

describe("SummaryRow", () => {
  it("shows the function name and the value as they come without a label or a formatter", () => {
    renderRow();

    expect(screen.getByText("sum:")).toBeInTheDocument();
    expect(screen.getByText("114.32")).toBeInTheDocument();
  });

  it("shows the translated label and the formatted value when given", () => {
    const formatSummary = jest.fn((_columnId: string, _type: SummaryType, value: number | string) => `$${value}`);
    renderRow({ getSummaryLabel: (type) => `Label ${type}`, formatSummary });

    expect(screen.getByText("Label sum:")).toBeInTheDocument();
    expect(screen.getByText("$114.32")).toBeInTheDocument();
    expect(formatSummary).toHaveBeenCalledWith(COLUMN_ID, "sum", 114.32);
  });

  it("shows nothing without summaries", () => {
    const { container } = renderRow({ summaryState: {} });

    expect(container).toBeEmptyDOMElement();
  });
});
