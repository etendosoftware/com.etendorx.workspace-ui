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

import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import Sidebar from "../Sidebar";
import { useCompanyMenuLogo } from "@/hooks/useCompanyMenuLogo";

const mockMarkBroken = jest.fn();
const LOGO_URL = "blob:logo";
const LOGO_NAME = "drawer.companyLogo";

jest.mock("@workspaceui/componentlibrary/src/components/Drawer/index", () => ({
  Drawer: ({ brandLogo }: { brandLogo?: ReactNode }) => <div data-testid="drawer-header">{brandLogo ?? "Etendo"}</div>,
}));
jest.mock("@/hooks/useCompanyMenuLogo", () => ({ useCompanyMenuLogo: jest.fn() }));
jest.mock("../ProcessModal/ProcessDefinitionModal", () => ({ __esModule: true, default: () => null }));
jest.mock("../Drawer/RecentlyViewed", () => ({ RecentlyViewed: () => null }));
jest.mock("@/hooks/useMenu", () => ({ useMenu: () => [] }));
jest.mock("@/hooks/useOpenMenuEntry", () => ({ useOpenMenuEntry: () => jest.fn() }));
jest.mock("../../hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("../../hooks/useMenuTranslation", () => ({ useMenuTranslation: () => ({ translateMenuItem: jest.fn() }) }));
jest.mock("../../hooks/useExpandedMenuItems", () => ({
  useExpandedMenuItems: () => ({ expandedItems: new Set(), setExpandedItems: jest.fn() }),
}));
jest.mock("@/contexts/language", () => ({
  useLanguage: () => ({ language: "en_US", prevLanguage: "en_US", getLabel: (code: string) => code }),
}));
jest.mock("@/stores/metadataStore", () => ({
  useMetadataZustandStore: (selector: (state: unknown) => unknown) => selector({ prefetchWindowData: jest.fn() }),
}));
jest.mock("@/utils/logger");

/** Stubs the menu logo of the session. */
const stubLogo = (url: string | null, loading = false) =>
  jest.mocked(useCompanyMenuLogo).mockReturnValue({ url, loading, markBroken: mockMarkBroken });

describe("Sidebar company logo", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows the menu logo of the session client instead of the Etendo logo", () => {
    stubLogo(LOGO_URL);

    render(<Sidebar />);

    expect(screen.getByRole("img", { name: LOGO_NAME })).toHaveAttribute("src", LOGO_URL);
    expect(screen.queryByText("Etendo")).toBeNull();
  });

  it("goes back to the Etendo logo when the menu logo cannot be drawn", () => {
    stubLogo(LOGO_URL);
    render(<Sidebar />);

    fireEvent.error(screen.getByRole("img", { name: LOGO_NAME }));

    expect(mockMarkBroken).toHaveBeenCalledTimes(1);
  });

  it("keeps the slot empty while the menu logo loads", () => {
    stubLogo(null, true);

    render(<Sidebar />);

    expect(screen.queryByText("Etendo")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the Etendo logo when the session has no menu logo", () => {
    stubLogo(null);

    render(<Sidebar />);

    expect(screen.getByText("Etendo")).toBeInTheDocument();
  });
});
