import { expect, NO_SESSION, test } from "../../support/fixtures";

/** The interface texts of the session, answered by Classic in the language of the user. */
const LABELS = /\/api\/erp\/meta\/labels/;
/** The texts of the login page, public because they are shown before the session starts. */
const LOGIN_LABELS = /\/api\/auth\/login-labels/;
/** Where the labels are kept in the browser, one entry per language. */
const LABELS_CACHE_PREFIX = "etendo_metadata_labels";

const ADD_WIDGET_KEY = "ETMETA_dashboard_addWidget_button";
const LOGIN_BUTTON_KEY = "ETMETA_login_buttons_submit";
const USERNAME_KEY = "ETMETA_login_fields_username_placeholder";

/** A text the application does not contain: if it is on screen, it came from the backend. */
const BACKEND_ADD_WIDGET = "Texto del backend: agregar widget";
const BACKEND_LOGIN_BUTTON = "Texto del backend: entrar";
const BACKEND_USERNAME_LABEL = "Texto del backend: usuario";

/**
 * Translations (ETC-47): the fixed texts of the interface come from the database, in the language of the user, and
 * a translation module can change one or add a language without a new release of the new UI. The language of the
 * session is a preference of the user, which a spec never changes: the backend answer is replaced on one request
 * with a text the application does not have, so the spec proves where the text comes from. No data or configuration
 * changes.
 */
test.describe("Translations - the texts come from the backend @smoke @session", () => {
  test.describe("login page, before the session starts", () => {
    test.use({ session: NO_SESSION });

    test("shows the texts the backend sends for the login", async ({ page }) => {
      let requested = false;
      await page.route(LOGIN_LABELS, (route) => {
        requested = true;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            [LOGIN_BUTTON_KEY]: BACKEND_LOGIN_BUTTON,
            [USERNAME_KEY]: BACKEND_USERNAME_LABEL,
          }),
        });
      });

      await page.goto("/");

      await expect(page.getByRole("button", { name: BACKEND_LOGIN_BUTTON })).toBeVisible();
      await expect(page.locator("#username")).toHaveAccessibleName(BACKEND_USERNAME_LABEL);
      expect(requested).toBe(true);
    });

    test("keeps the login usable when the backend sends no texts", async ({ page }) => {
      await page.route(LOGIN_LABELS, (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
      );

      await page.goto("/");

      // The texts of the application are the fallback: the user can still log in
      await expect(page.getByRole("button", { name: "Log In" })).toBeVisible();
    });
  });

  test("shows the text the backend sends for the session", async ({ app, page }) => {
    await app.auth.expectStillLoggedIn();
    // A language kept in the browser would hide the answer of the backend
    await page.evaluate((prefix) => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix)) localStorage.removeItem(key);
      }
    }, LABELS_CACHE_PREFIX);

    let requested = false;
    await page.route(LABELS, async (route) => {
      requested = true;
      const response = await route.fetch();
      const labels = (await response.json()) as Record<string, string>;
      await route.fulfill({ response, json: { ...labels, [ADD_WIDGET_KEY]: BACKEND_ADD_WIDGET } });
    });

    await page.reload();

    await expect(page.getByRole("button", { name: BACKEND_ADD_WIDGET })).toBeVisible();
    expect(requested).toBe(true);
  });
});
