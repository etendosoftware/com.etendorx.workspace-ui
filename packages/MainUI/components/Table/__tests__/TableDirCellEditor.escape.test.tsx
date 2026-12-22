/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License. You may obtain a copy of the License at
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

jest.mock("@workspaceui/componentlibrary/src/components/Menu", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

jest.mock("../utils/keyboardNavigation", () => ({
  useKeyboardNavigation: () => ({
    handleKeyDown: jest.fn().mockResolvedValue(false),
    setFocused: jest.fn(),
  }),
}));

import type React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { FieldType } from "@workspaceui/api-client/src/api/types";
import type { Field } from "@workspaceui/api-client/src/api/types";
import { TableDirCellEditor } from "../CellEditors/TableDirCellEditor";

const field = {
  id: "FIELD-1",
  name: "organization",
  label: "Organization",
  type: FieldType.TABLEDIR,
  required: false,
} as unknown as Field;

const editor = (
  <TableDirCellEditor
    value=""
    onChange={jest.fn()}
    onBlur={jest.fn()}
    field={field}
    hasError={false}
    disabled={false}
  />
);

describe("TableDirCellEditor — Escape in the search input", () => {
  it("takes the focus out of the selector, to its row, so the next Escape cancels the row", () => {
    render(
      <table>
        <tbody>
          <tr data-testid="row">
            <td>{editor}</td>
          </tr>
        </tbody>
      </table>
    );

    const search = screen.getByPlaceholderText("Search organization...");
    search.focus();
    fireEvent.keyDown(search, { key: "Escape" });

    expect(screen.getByTestId("row")).toHaveFocus();
    expect(screen.getByRole("combobox")).not.toHaveFocus();
  });

  it("keeps an existing tabindex of the row", () => {
    render(
      <table>
        <tbody>
          <tr data-testid="row" tabIndex={0}>
            <td>{editor}</td>
          </tr>
        </tbody>
      </table>
    );

    fireEvent.keyDown(screen.getByPlaceholderText("Search organization..."), { key: "Escape" });

    expect(screen.getByTestId("row")).toHaveAttribute("tabindex", "0");
  });

  it("returns the focus to the selector when it is not inside a row", () => {
    render(editor);

    fireEvent.keyDown(screen.getByPlaceholderText("Search organization..."), { key: "Escape" });

    expect(screen.getByRole("combobox")).toHaveFocus();
  });
});
