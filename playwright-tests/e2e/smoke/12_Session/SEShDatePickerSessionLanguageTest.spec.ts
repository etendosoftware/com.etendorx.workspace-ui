import type { Page } from "@playwright/test";
import type { App } from "../../support/components";
import { LOGIN_ONLY, expect, test } from "../../support/fixtures";
import { runAndWaitForFormInitialization } from "../../support/wait";

/** "Conversion Rates" (core data): a window with date fields in the form and in the grid. */
const CONVERSION_RATES = { search: "conversion", menuId: "103" };
const DATE_FIELD = "Valid From Date";

/** The language of the session lives in the browser; the user's default language is never changed. */
const setSessionLanguage = async (page: Page, language: "es_ES" | "en_US") => {
  await page.evaluate((value) => localStorage.setItem("language", JSON.stringify(value)), language);
  await page.reload();
};

const openConversionRates = async (app: App) => {
  await app.sidebar.search(CONVERSION_RATES.search);
  await app.sidebar.menuEntry(CONVERSION_RATES.menuId).click();
};

/** A new record in the form, once it is initialized: it would reset what the test types before that. */
const openNewRecordForm = async (page: Page, app: App) => {
  await openConversionRates(app);
  await runAndWaitForFormInitialization(page, () => app.toolbar.newRecord());
};

/**
 * Date pickers (ETC-46): month and day names and the order of the date follow the language of the session, not the
 * one of the browser. The texts of buttons and messages are backend messages, as in Classic: in English until a
 * translation module gives them another language. The browser is in English in every case; nothing is saved.
 */
test.describe("Date picker - the language of the session, not of the browser @smoke @session", () => {
  test.use({ locale: "en-US", session: LOGIN_ONLY });

  test("the picker of a form field names the months and the days in Spanish with the session in Spanish and the browser in English", async ({
    app,
    page,
  }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await openNewRecordForm(page, app);

    await page.getByRole("button", { name: `Open the date picker (${DATE_FIELD})` }).click();

    const picker = page.getByTestId("DateTimePicker");
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("combobox", { name: "Month" })).toContainText("Enero");
    await expect(picker.getByRole("combobox", { name: "Month" })).not.toContainText("January");
    await expect(picker.getByRole("columnheader", { name: "Lunes" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Today" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Clear" })).toBeVisible();
  });

  test("a date chosen in the picker is written in the pattern of the installation", async ({ app, page }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await openNewRecordForm(page, app);

    await page.getByRole("button", { name: `Open the date picker (${DATE_FIELD})` }).click();
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const iso = `${now.getFullYear()}-${month}-15`;
    await page.getByTestId(`DateTimePicker__day-${iso}`).click();

    // Classic's pattern (dd-MM-yyyy): the day first, with dashes, whatever the browser's regional settings
    await expect(page.getByRole("textbox", { name: DATE_FIELD, exact: true })).toHaveValue(
      `15-${month}-${now.getFullYear()}`
    );
    await expect(page.getByTestId("DateTimePicker")).toHaveCount(0);
  });

  test("the picker opens and closes with the keyboard", async ({ app, page }) => {
    await app.auth.expectStillLoggedIn();
    await openNewRecordForm(page, app);

    const field = page.getByRole("textbox", { name: DATE_FIELD, exact: true });
    await field.focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(page.getByTestId("DateTimePicker")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("DateTimePicker")).toHaveCount(0);
    await expect(field).toBeFocused();
  });

  test("an invalid typed date shows the message of the application, in the session language", async ({ app, page }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await openNewRecordForm(page, app);

    const field = page.getByRole("textbox", { name: DATE_FIELD, exact: true });
    await field.fill("99-99-2011");
    await field.blur();

    // The text of the application, not the browser's validation bubble
    await expect(page.getByRole("alert").filter({ hasText: "Invalid date" })).toBeVisible();
  });

  test("the calendar of a grid date filter names the months and days in the session language", async ({
    app,
    page,
  }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await openConversionRates(app);

    await page.getByTitle(`Open date picker for ${DATE_FIELD}`).filter({ visible: true }).first().click();

    const months = page.getByTestId("DateRangeModal__month");
    await expect(months).toContainText("Ene");
    await expect(months).not.toContainText("Jan");
  });

  test("the date of an advanced filter is chosen in the own picker and written in the installation pattern", async ({
    app,
    page,
  }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await openConversionRates(app);

    await page
      .getByRole("button", { name: /avanzad|advanced/i })
      .first()
      .click();
    await page.getByText("Column", { exact: true }).last().click();
    await page.getByText(DATE_FIELD, { exact: true }).last().click();
    await page.getByText("Condition", { exact: true }).last().click();
    await page.getByText(/^= /).first().click();
    await page.getByRole("button", { name: "Open the date picker" }).last().click();
    await expect(page.getByTestId("DateTimePicker").getByRole("combobox", { name: "Month" })).toContainText("Enero");
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    await page.getByTestId(`DateTimePicker__day-${now.getFullYear()}-${month}-15`).click();

    await expect(page.getByPlaceholder("dd-mm-yyyy")).toHaveValue(`15-${month}-${now.getFullYear()}`);
  });

  test("the date parameter of a process uses the same picker", async ({ app, page }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await app.sidebar.openMenuEntry("Create Invoices From Orders", "28D5CB59D59243FAA495AABD3775C692");
    await expect(app.processModal.title).toBeVisible();

    await page.getByRole("button", { name: "Open the date picker (Invoice Date)" }).click();

    const picker = page.getByTestId("DateTimePicker");
    await expect(picker.getByRole("combobox", { name: "Month" })).toContainText("Enero");
    await expect(picker.getByRole("columnheader", { name: "Lunes" })).toBeVisible();
  });

  test("a time field has its own picker and reports an invalid time", async ({ app, page }) => {
    await app.auth.expectStillLoggedIn();
    await setSessionLanguage(page, "es_ES");
    await app.sidebar.search("process request");
    await app.sidebar.menuEntry("BE86736DF4AB4568A316A3922E6D6B7B").click();
    await runAndWaitForFormInitialization(page, () => app.toolbar.newRecord());
    // "Start Time" only shows when the process is scheduled
    await app.field.select("Timing", "Schedule");

    await page
      .getByRole("button", { name: /Open the time picker/ })
      .first()
      .click();
    const picker = page.getByTestId("DateTimePicker");
    await expect(picker.getByRole("button", { name: "Now" })).toBeVisible();
    await picker.getByLabel("Hours").fill("14");
    await picker.getByLabel("Minutes").fill("30");
    await picker.getByRole("button", { name: "OK" }).click();
    const time = page.getByPlaceholder("hh:mm:ss").first();
    await expect(time).toHaveValue(/^14:30:\d{2}$/);

    await time.fill("25:00");
    await time.blur();
    await expect(page.getByRole("alert").filter({ hasText: "Invalid time" })).toBeVisible();
  });
});
