import { DEFAULT_PASSWORD, DEFAULT_USER } from "../../../playwright.config";
import { expect, NO_SESSION, test } from "../../support/fixtures";
import { expectImageLoaded } from "../../support/images";

test.describe("Login Tests - Etendo @smoke", () => {
  test.use({ session: NO_SESSION });

  test("should display login page correctly", async ({ page }) => {
    await page.goto("/");

    // Verify login elements
    await expect(page.locator("#username")).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Login" })).toBeVisible();

    // Check that fields are empty
    await expect(page.locator("#username")).toHaveValue("");
    await expect(page.locator("#password")).toHaveValue("");
  });

  test("shows the login logos configured in Classic (System Info)", async ({ page }) => {
    await page.goto("/");

    // The core ships the "yourCOMPANY" and "yourIT-SERVICE" pictures as System Info login logos (ETC-122)
    await expectImageLoaded(page.getByRole("img", { name: "Company logo" }));
    await expectImageLoaded(page.getByRole("img", { name: "IT service logo" }));
  });

  test("should login successfully with valid credentials", async ({ app, page }) => {
    await app.auth.login(DEFAULT_USER, DEFAULT_PASSWORD);

    // Verify that the main interface loaded
    await expect(page.locator("body")).toBeVisible();
    await expect(page.getByRole("button", { name: "Login" })).toHaveCount(0);
  });

  test("should handle invalid credentials", async ({ page }) => {
    await page.goto("/");

    await page.locator("#username").waitFor({ state: "visible", timeout: 10_000 });
    await page.locator("#username").fill("invalid");
    await page.locator("#password").fill("invalid");
    await page.getByRole("button", { name: "Login" }).click();

    // Verify that the error message is displayed
    await expect(page.getByText("Login failed")).toBeVisible({ timeout: 10_000 });
  });
});
