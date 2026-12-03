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

jest.mock("material-react-table", () => ({
  ...jest.requireActual("material-react-table"),
  MRT_SelectCheckbox: () => <input type="checkbox" aria-label="Select all" />,
}));

import { fireEvent, render, screen } from "@testing-library/react";
import type { MRT_TableInstance } from "material-react-table";
import type { EntityData } from "@workspaceui/api-client/src/api/types";
import { SelectColumnHeader, buildSelectColumnDef } from "../SelectColumnHeader";

const LABEL = "Clear all column filters";

const buildTable = (columnFilters: Array<{ id: string; value: unknown }>) => {
  const setColumnFilters = jest.fn();
  const table = {
    getState: () => ({ columnFilters }),
    setColumnFilters,
  } as unknown as MRT_TableInstance<EntityData>;
  return { table, setColumnFilters };
};

const renderHeader = (columnFilters: Array<{ id: string; value: unknown }>, showSelectAll = true) => {
  const { table, setColumnFilters } = buildTable(columnFilters);
  render(<SelectColumnHeader table={table} label={LABEL} showSelectAll={showSelectAll} />);
  return { setColumnFilters, button: screen.getByRole("button", { name: LABEL }) };
};

describe("SelectColumnHeader", () => {
  it("clears every column filter when the funnel is pressed", () => {
    const { setColumnFilters, button } = renderHeader([{ id: "expectedDate", value: " - 2026-12-11" }]);

    expect(button).toBeEnabled();
    fireEvent.click(button);

    expect(setColumnFilters).toHaveBeenCalledWith([]);
  });

  it("disables the funnel while no column filter is applied", () => {
    const { button } = renderHeader([]);

    expect(button).toBeDisabled();
  });

  it("keeps the select-all checkbox only for multiple selection", () => {
    renderHeader([], true);
    expect(screen.getByRole("checkbox", { name: "Select all" })).toBeInTheDocument();
  });

  it("shows only the funnel for single selection", () => {
    renderHeader([], false);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("is the header of the checkbox column built for the grid", () => {
    const { table } = buildTable([]);
    const Header = buildSelectColumnDef(LABEL, false).Header as (props: { table: typeof table }) => JSX.Element;

    render(<Header table={table} />);

    expect(screen.getByRole("button", { name: LABEL })).toBeDisabled();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
