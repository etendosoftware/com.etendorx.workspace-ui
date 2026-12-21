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
import BrandLogo from "../BrandLogo";
import { logger } from "@/utils/logger";

jest.mock("@/utils/logger");

const LOGO_URL = "/api/auth/login-logo?logo=company&v=1";
const OTHER_LOGO_URL = "/api/auth/login-logo?logo=company&v=2";
const ALT = "Company logo";
const LINK = "https://www.example.com";

const fallback = <span>Etendo</span>;

describe("BrandLogo", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows the configured logo with a fixed height and a proportional width", () => {
    render(<BrandLogo src={LOGO_URL} alt={ALT} className="h-8" fallback={fallback} />);

    const logo = screen.getByRole("img", { name: ALT });
    expect(logo).toHaveAttribute("src", LOGO_URL);
    expect(logo).toHaveClass("h-8", "w-auto", "object-contain");
    expect(screen.queryByText("Etendo")).toBeNull();
  });

  it("shows the Etendo logo when no logo is configured", () => {
    render(<BrandLogo src={null} alt={ALT} className="h-8" fallback={fallback} />);

    expect(screen.getByText("Etendo")).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the Etendo logo and only logs it when the logo fails to load", () => {
    const onLoadError = jest.fn();
    render(<BrandLogo src={LOGO_URL} alt={ALT} className="h-8" fallback={fallback} onLoadError={onLoadError} />);

    fireEvent.error(screen.getByRole("img", { name: ALT }));

    expect(screen.getByText("Etendo")).toBeInTheDocument();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it("tries a new logo again after a failed one", () => {
    const { rerender } = render(<BrandLogo src={LOGO_URL} alt={ALT} className="h-8" fallback={fallback} />);
    fireEvent.error(screen.getByRole("img", { name: ALT }));

    rerender(<BrandLogo src={OTHER_LOGO_URL} alt={ALT} className="h-8" fallback={fallback} />);

    expect(screen.getByRole("img", { name: ALT })).toHaveAttribute("src", OTHER_LOGO_URL);
  });

  it("opens the configured address in another tab, as Classic", () => {
    render(<BrandLogo src={LOGO_URL} alt={ALT} className="h-8" href={LINK} />);

    const link = screen.getByRole("link", { name: ALT });
    expect(link).toHaveAttribute("href", LINK);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("is not a link without an address", () => {
    render(<BrandLogo src={LOGO_URL} alt={ALT} className="h-8" />);

    expect(screen.queryByRole("link")).toBeNull();
  });
});
