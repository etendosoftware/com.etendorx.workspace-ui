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
import Login from "../Login";
import { NO_LOGIN_BRANDING } from "@/utils/branding/loginBranding";

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock("@/hooks/useSSO", () => ({
  useSSO: () => ({ config: null, startAuth0: jest.fn(), startMiddleware: jest.fn() }),
}));

jest.mock("@/components/SSO/ProviderIconButtons", () => ({
  __esModule: true,
  default: () => null,
}));

const TITLE = "Etendo";
const COMPANY_LOGO = "/api/auth/login-logo?logo=company&v=1";
const IT_SERVICE_LOGO = "/api/auth/login-logo?logo=itService&v=2";
const COMPANY_LINK = "https://www.example.com";

const CENTERED = "justify-center";
const COMPANY_LOGO_ONLY = { ...NO_LOGIN_BRANDING, companyLogoUrl: COMPANY_LOGO };

const header = () => screen.getByTestId("Login__header");

const renderLogin = (branding = NO_LOGIN_BRANDING) =>
  render(<Login title={TITLE} onSubmit={jest.fn()} branding={branding} />);

describe("Login logos", () => {
  it("shows the company login logo in the header instead of the Etendo logo, and the IT service one below", () => {
    renderLogin({
      companyLogoUrl: COMPANY_LOGO,
      companyLinkUrl: COMPANY_LINK,
      itServiceLogoUrl: IT_SERVICE_LOGO,
      itServiceLinkUrl: null,
    });

    expect(screen.getByRole("link", { name: "login.companyLogo" })).toHaveAttribute("href", COMPANY_LINK);
    expect(screen.getByRole("img", { name: "login.itServiceLogo" })).toHaveAttribute("src", IT_SERVICE_LOGO);
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("shows the Etendo logo and title when no logo is configured", () => {
    renderLogin();

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the Etendo logo when no branding is given", () => {
    render(<Login title={TITLE} onSubmit={jest.fn()} />);

    expect(screen.getByText(TITLE)).toBeInTheDocument();
  });

  it("centers the company logo in the header", () => {
    renderLogin(COMPANY_LOGO_ONLY);

    expect(header()).toHaveClass(CENTERED);
  });

  it("keeps the Etendo logo and title on the left when no logo is configured", () => {
    renderLogin();

    expect(header()).not.toHaveClass(CENTERED);
  });

  it("keeps the Etendo logo and title on the left when the company logo cannot be loaded", () => {
    renderLogin(COMPANY_LOGO_ONLY);

    fireEvent.error(screen.getByRole("img", { name: "login.companyLogo" }));

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(header()).not.toHaveClass(CENTERED);
  });
});
