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

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import Select from "../index";
import type { Option } from "../types";
import { TYPING_PAUSE_MS } from "../useTypeToSelect";

/** Theme whose every palette entry resolves to a colour, so the select can be drawn without the full theme. */
const mockAnyColorTheme = (): unknown =>
  new Proxy(() => "#000000", {
    get: (_target, key) => (key === Symbol.toPrimitive ? () => "#000000" : mockAnyColorTheme()),
  });

jest.mock("@mui/material", () => ({
  ...jest.requireActual("@mui/material"),
  useTheme: () => mockAnyColorTheme(),
}));
jest.mock("../style", () => ({ useStyle: () => ({ sx: { root: { "& .MuiInput-root": {} } } }) }));

const ADMIN = "QA Testing Admin";
const SPAIN = "F&B España";
const USA = "F&B US";
const SYSTEM = "System Administrator";
const OPTIONS = [ADMIN, SPAIN, USA, SYSTEM].map((title) => ({ id: title, value: title, title }));

const onChange = jest.fn();
const onKeyDown = jest.fn();

const Harness = ({ typeToSelect }: { typeToSelect?: boolean }) => {
  const [value, setValue] = useState<Option | null>(OPTIONS[0]);
  return (
    <Select
      id="role"
      title="Role"
      options={OPTIONS}
      value={value}
      onChange={(_event, option) => {
        onChange(option?.title);
        setValue(option);
      }}
      onKeyDown={onKeyDown}
      typeToSelect={typeToSelect}
    />
  );
};

const renderSelect = (typeToSelect = true) => {
  const { container } = render(<Harness typeToSelect={typeToSelect} />);
  const field = screen.getByRole("combobox");
  act(() => field.focus());
  return { field, announcement: container.querySelector("[aria-live='polite']") };
};

/** Presses the keys one by one. */
const press = (field: HTMLElement, ...keys: string[]) => {
  for (const key of keys) fireEvent.keyDown(field, { key });
};

describe("Select with typeToSelect", () => {
  let now = 0;

  beforeEach(() => {
    jest.clearAllMocks();
    now = 100_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("selects the option that starts with the letter without opening the list, and announces it", () => {
    const { field, announcement } = renderSelect();

    press(field, "s");

    expect(field).toHaveValue(SYSTEM);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(announcement).toHaveTextContent(SYSTEM);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it("moves through the options that start with the same letter", () => {
    const { field } = renderSelect();

    press(field, "f");
    expect(field).toHaveValue(SPAIN);
    press(field, "f");
    expect(field).toHaveValue(USA);
    press(field, "f");
    expect(field).toHaveValue(SPAIN);
  });

  it("selects the option that starts with several letters typed quickly, spaces included", () => {
    const { field } = renderSelect();

    press(field, "f", "&", "b", " ", "u");

    expect(field).toHaveValue(USA);
    expect(onChange.mock.calls).toEqual([[SPAIN], [USA]]);
  });

  it("starts a new text after a pause", () => {
    const { field } = renderSelect();

    press(field, "f");
    now += TYPING_PAUSE_MS;
    press(field, "f", "&");

    expect(field).toHaveValue(USA);
  });

  it("starts again with the last letter when the text matches nothing", () => {
    const { field } = renderSelect();

    press(field, "f", "s");

    expect(field).toHaveValue(SYSTEM);
  });

  it("does not report a change when the option stays the same", () => {
    const { field } = renderSelect();

    press(field, "q", "z", " ");

    expect(field).toHaveValue(ADMIN);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the shortcuts and the navigation keys alone", () => {
    const { field } = renderSelect();

    expect(fireEvent.keyDown(field, { key: "s", ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(field, { key: "s", altKey: true })).toBe(true);
    expect(fireEvent.keyDown(field, { key: "s", metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(field, { key: "Tab" })).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not let the keys edit the text of the field", () => {
    const { field } = renderSelect();

    for (const key of ["s", " ", "Backspace", "Delete"]) {
      expect(fireEvent.keyDown(field, { key })).toBe(false);
    }
    expect(field).toHaveAttribute("aria-autocomplete", "none");
  });

  it("selects with the list open and keeps the arrows and Enter working", () => {
    const { field, announcement } = renderSelect();

    press(field, "ArrowDown");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    press(field, "f");
    expect(field).toHaveValue(SPAIN);
    press(field, "ArrowDown", "Enter");

    expect(field).toHaveValue(USA);
    expect(announcement).toBeEmptyDOMElement();
  });
});

describe("Select with typeToSelect, as the selectors of the form", () => {
  beforeEach(() => jest.clearAllMocks());

  it("opens the list with Space, on the selected option", () => {
    const { field } = renderSelect();

    press(field, " ");

    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: ADMIN })).toHaveClass("Mui-focused");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("opens the list with Space right after a letter", () => {
    const { field } = renderSelect();

    press(field, "s", " ");

    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(field).toHaveValue(SYSTEM);
  });

  it("takes the option reached with the arrows with Tab, and lets the focus move on", () => {
    const { field } = renderSelect();

    press(field, "ArrowDown", "ArrowDown");
    expect(screen.getByRole("option", { name: SPAIN })).toHaveClass("Mui-focused");

    expect(fireEvent.keyDown(field, { key: "Tab" })).toBe(true);
    expect(field).toHaveValue(SPAIN);
  });

  it("discards the option reached with the arrows with Escape", () => {
    const { field } = renderSelect();

    press(field, "ArrowDown", "ArrowDown", "Escape", "Tab");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field).toHaveValue(ADMIN);
  });
});

describe("Select without typeToSelect", () => {
  it("keeps filtering the list with the text typed", () => {
    const { field, announcement } = renderSelect(false);

    expect(fireEvent.keyDown(field, { key: "s" })).toBe(true);
    fireEvent.change(field, { target: { value: "US" } });

    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([USA]);
    expect(announcement).toBeNull();
    expect(field).toHaveAttribute("aria-autocomplete", "list");
  });
});
