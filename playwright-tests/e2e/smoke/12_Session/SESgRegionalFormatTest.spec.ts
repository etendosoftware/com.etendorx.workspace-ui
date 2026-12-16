import type { Page } from "@playwright/test";
import type { App } from "../../support/components";
import { LOGIN_ONLY, expect, test } from "../../support/fixtures";

/** "Conversion Rates" (core data): dates and rates, the same in every installation. */
const CONVERSION_RATES = { search: "conversion", menuId: "103" };
/**
 * The rate row EUR → USD of the third quarter of 2011: 30 cannot be a month, so the order of the date shows. The
 * date pattern of this installation is `dd-MM-yyyy` (`dateFormat.java`), the one Classic shows.
 */
const ROW = {
  currency: "EUR",
  toCurrency: "USD",
  validTo: "30-09-2011",
  browserDate: { es: "30/09/2011", en: "09/30/2011" },
};

/**
 * The session is in English in both cases (the user's default language): only the regional settings of the
 * browser change. ETC-48: dates follow the installation, as in Classic, so they read the same in both; the order and
 * symbols of the numbers follow the browser, not the language of the session.
 */
const openConversionRates = async (page: Page, app: App) => {
  await app.sidebar.search(CONVERSION_RATES.search);
  await app.sidebar.menuEntry(CONVERSION_RATES.menuId).click();
  return page.getByRole("row").filter({ hasText: ROW.currency }).filter({ hasText: ROW.toCurrency });
};

test.describe("Regional format - dates follow the installation, numbers the browser @smoke @session", () => {
  test.describe("browser in Spanish (Spain)", () => {
    test.use({ locale: "es-ES", session: LOGIN_ONLY });

    test("shows the dates of the installation and the decimal symbol of the browser, not those of the session language", async ({
      app,
      page,
    }) => {
      const rows = await openConversionRates(page, app);
      const row = rows.filter({ hasText: ROW.validTo }).first();
      await expect(row).toBeVisible();
      await expect(row).toContainText("0,333333");
      await expect(row).not.toContainText("0.333333");
      // Not the date order of the browser
      await expect(rows.filter({ hasText: ROW.browserDate.es })).toHaveCount(0);
    });
  });

  test.describe("browser in English (US)", () => {
    test.use({ locale: "en-US", session: LOGIN_ONLY });

    test("shows the same dates of the installation and the decimal symbol of the browser", async ({ app, page }) => {
      const rows = await openConversionRates(page, app);
      const row = rows.filter({ hasText: ROW.validTo }).first();
      await expect(row).toBeVisible();
      await expect(row).toContainText("0.333333");
      await expect(row).not.toContainText("0,333333");
      await expect(rows.filter({ hasText: ROW.browserDate.en })).toHaveCount(0);
    });
  });
});
