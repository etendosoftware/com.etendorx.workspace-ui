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

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { theme } from "@workspaceui/componentlibrary/src/theme";
import { useState } from "react";
import ProfileModal from "../ProfileModal";
import type { ProfileModalProps } from "../types";
import { ROLE_SELECT_ID } from "../constants";
import { createProfileModalProps, createRole } from "../test-utils/profileModalProps";

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock("@/contexts/language", () => ({
  useLanguage: () => ({
    language: "en_US",
    getFlag: (language: string) => `flag-${language}`,
    getLabel: (key: string) => key,
  }),
}));

jest.mock("@/hooks/useSSO", () => ({
  useSSO: () => ({ config: { enabled: false }, startLink: jest.fn() }),
}));

jest.mock("../UserProfile", () => ({ __esModule: true, default: () => <button type="button">log out</button> }));

// The global IconButton mock drops the click handler this suite opens the menu with.
jest.mock("@workspaceui/componentlibrary/src/components/IconButton", () => ({
  __esModule: true,
  default: ({ onClick, ariaLabel }: { onClick?: React.MouseEventHandler<HTMLButtonElement>; ariaLabel?: string }) => (
    <button type="button" onClick={onClick} aria-label={ariaLabel} />
  ),
}));

const USER_NAME = "John Doe";
const SYSTEM_ROLE = "System Administrator";
const SALES_ROLE = "Sales";
const CLIENT = "client-1";
const field = (name: string) => document.getElementById(`${name}-select`) as HTMLInputElement;

const SESSION_ROLE = {
  ...createRole("role-1"),
  name: "Role 1",
  organizations: [
    { id: "org-1", name: "Org 1", warehouses: [{ id: "wh-1", name: "WH 1" }] },
    {
      id: "org-2",
      name: "Branch",
      warehouses: [
        { id: "wh-2", name: "North" },
        { id: "wh-3", name: "South" },
      ],
    },
  ],
};

const SALES = {
  id: "role-sales",
  name: SALES_ROLE,
  client: CLIENT,
  organizations: [{ id: "org-sales", name: "Store", warehouses: [{ id: "wh-sales", name: "Depot" }] }],
};

const Harness = (overrides: Partial<ProfileModalProps>) => {
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  return (
    <ThemeProvider theme={theme}>
      <ProfileModal
        {...createProfileModalProps({
          roles: [SESSION_ROLE, { ...createRole("0"), name: SYSTEM_ROLE, organizations: [] }, SALES],
          ...overrides,
          saveAsDefault,
          onSaveAsDefaultChange: (event) => setSaveAsDefault(event.target.checked),
        })}
      />
    </ThemeProvider>
  );
};

const openMenu = async () => {
  fireEvent.click(screen.getByRole("button", { name: USER_NAME }));
  await waitFor(() => expect(field("role")).toHaveFocus());
};

const type = (target: HTMLElement, key: string) => fireEvent.keyDown(target, { key });

describe("ProfileModal with the keyboard", () => {
  it("opens as a dialog with the focus on the Role field", async () => {
    render(<Harness />);

    await openMenu();

    expect(field("role").id).toBe(ROLE_SELECT_ID);
    expect(screen.getByRole("dialog", { name: "navigation.profile.profileLabel" })).toBeInTheDocument();
  });

  it("selects a role with one letter and applies it", async () => {
    const changeProfile = jest.fn().mockResolvedValue(undefined);
    render(<Harness changeProfile={changeProfile} />);
    await openMenu();

    type(field("role"), "S");
    expect(field("role")).toHaveValue(SYSTEM_ROLE);
    await act(async () => {
      fireEvent.click(screen.getByTestId("profile-save-button"));
    });

    expect(changeProfile).toHaveBeenCalledWith(expect.objectContaining({ role: "0" }));
  });

  it("applies the selection with Enter from the field", async () => {
    const changeProfile = jest.fn().mockResolvedValue(undefined);
    render(<Harness changeProfile={changeProfile} />);
    await openMenu();

    type(field("role"), "S");
    await act(async () => {
      type(field("role"), "Enter");
    });

    expect(changeProfile).toHaveBeenCalledTimes(1);
    expect(changeProfile).toHaveBeenCalledWith(expect.objectContaining({ role: "0" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does nothing with Enter when nothing changed or the key is held down", async () => {
    const changeProfile = jest.fn();
    render(<Harness changeProfile={changeProfile} />);
    await openMenu();

    type(field("role"), "Enter");
    type(field("role"), "S");
    fireEvent.keyDown(field("role"), { key: "Enter", repeat: true });

    expect(changeProfile).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("takes the option of an open list with the first Enter and applies it with the second", async () => {
    const changeProfile = jest.fn().mockResolvedValue(undefined);
    render(<Harness changeProfile={changeProfile} />);
    await openMenu();

    type(field("role"), "ArrowDown");
    type(field("role"), "ArrowDown");
    type(field("role"), "Enter");
    expect(field("role")).toHaveValue(SYSTEM_ROLE);
    expect(changeProfile).not.toHaveBeenCalled();
    await act(async () => {
      type(field("role"), "Enter");
    });

    expect(changeProfile).toHaveBeenCalledWith(expect.objectContaining({ role: "0" }));
  });

  it("moves to the next role with the same letter and fills in its organization and warehouse", async () => {
    render(<Harness />);
    await openMenu();

    type(field("role"), "s");
    type(field("role"), "s");

    expect(field("role")).toHaveValue(SALES_ROLE);
    expect(field("organization")).toHaveValue("Store");
    expect(field("warehouse")).toHaveValue("Depot");
  });

  it("selects the organization, the warehouse and the language by typing", async () => {
    render(<Harness />);
    await openMenu();

    type(field("organization"), "b");
    expect(field("organization")).toHaveValue("Branch");
    expect(field("warehouse")).toHaveValue("North");
    type(field("warehouse"), "s");
    expect(field("warehouse")).toHaveValue("South");
    type(field("language"), "s");
    expect(field("language")).toHaveValue("Spanish");
  });

  it("opens with the values of the session after closing it without applying", async () => {
    render(<Harness />);
    await openMenu();
    type(field("role"), "s");
    type(field("language"), "s");
    expect(screen.getByText("flag-es_ES")).toBeInTheDocument();

    fireEvent.click(screen.getByText("common.cancel"));
    await openMenu();

    expect(field("role")).toHaveValue("Role 1");
    expect(field("organization")).toHaveValue("Org 1");
    expect(field("warehouse")).toHaveValue("WH 1");
    expect(field("language")).toHaveValue("English");
    expect(screen.getByText("flag-en_US")).toBeInTheDocument();
  });

  it("keeps the focus on Save as default when it is ticked", async () => {
    render(<Harness />);
    await openMenu();
    const checkbox = screen.getByRole("checkbox");
    act(() => checkbox.focus());

    fireEvent.click(checkbox);

    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("checkbox")).toHaveFocus();
  });
});
