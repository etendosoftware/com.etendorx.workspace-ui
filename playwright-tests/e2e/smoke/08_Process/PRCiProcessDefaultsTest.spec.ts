import { expect, test } from "../../support/fixtures";

const PLACEHOLDER = "Select an option";

/**
 * Initial values of the parameters of a process, as Classic (ETP-6344). A parameter the process gives a default
 * starts on it, even when its options load before the answer of the server with the defaults; one without a default
 * starts empty, and the organization of the session is not poured into it.
 */
test.describe("Process parameters - default values @smoke @process", () => {
  test("Generate Invoices starts on the organization of the session", async ({ app, page }) => {
    await app.sidebar.search("generate invoices");
    await page.getByRole("button", { name: "Generate Invoices" }).first().click();

    // The role of the suite works in the organization "Spain": the first one in alphabetical order is another
    await expect(app.field.selector("Invoice Organization")).toContainText("Spain", { timeout: 30_000 });
  });

  test("Valued Stock Report starts with an empty organization, not an internal code", async ({ app, page }) => {
    await app.sidebar.search("valued stock");
    await page.getByRole("button", { name: "Valued Stock Report" }).first().click();

    const organization = app.field.selector("Organization");
    await expect(organization).toBeVisible({ timeout: 30_000 });
    await expect(organization).toContainText(PLACEHOLDER);
    await expect(organization).not.toContainText(/[0-9A-F]{32}/);
  });
});
