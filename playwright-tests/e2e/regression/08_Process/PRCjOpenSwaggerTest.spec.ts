import type { Page } from "@playwright/test";
import { expect, test } from "../../support/fixtures";
import { ROLE } from "../../support/registry/data";

const CONFIRM_DELETE = /Are you sure you want to delete/;
const DELETED = /has been deleted successfully/;
const SWAGGER_TIMEOUT = 30_000;
/** Where Classic serves the Swagger UI of a flow, filtered with `?tag=<flow name>`. */
const SWAGGER_PATH = /\/web\/com\.etendoerp\.openapi\/$/;

const SWAGGER_PATH_ANYWHERE = /\/web\/com\.etendoerp\.openapi\//;

/** Flow names that must reach the Swagger page intact: a space and accents are encoded in the URL. */
const FLOW_NAMES = [
  { title: "a name with spaces", base: "PRCj Swagger flow" },
  { title: "a name with accents", base: "PRCj Swágger ñandú flow" },
];

/** Confirms the delete dialog of the toolbar and waits for the success message. */
async function confirmDelete(page: Page): Promise<void> {
  await expect(page.getByText(CONFIRM_DELETE)).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(DELETED)).toBeVisible();
}

/**
 * "Open Swagger" of the OpenAPI Flows window (ETC-68): the button opens the Swagger UI of the selected flow in a new
 * tab, on the Classic host, and the page shows that flow. The window is only open to System Administrator. The spec
 * creates its own flow, with a name that has to be encoded in the URL, and deletes it at the end.
 */
test.describe("OpenAPI Flows - Open Swagger @regression @process", () => {
  for (const { title, base } of FLOW_NAMES) {
    test(`opens the Swagger UI of the selected flow in a new tab (${title})`, async ({ app, data, page }) => {
      const flowName = data.uniqueValue(base);
      // A system role on an instance without purpose (a fresh database) is asked for it: the dialog is closed
      await app.instancePurpose.runAndDismiss(() =>
        app.auth.switchProfile({ roleName: ROLE.SYSTEM_ADMINISTRATOR.name })
      );
      await app.sidebar.navigateTo("openApiFlows");
      await app.toolbar.newRecord();
      await app.field.fill("Name", flowName);
      await app.toolbar.save();

      try {
        const opened = page.waitForEvent("popup", { timeout: SWAGGER_TIMEOUT });
        await app.toolbar.process("Open Swagger");
        const swagger = await opened;
        // The tab goes through /meta/legacy/redirect, which primes a Classic session, before the real Swagger path
        await swagger.waitForURL(SWAGGER_PATH_ANYWHERE, { timeout: SWAGGER_TIMEOUT });

        const url = new URL(swagger.url());
        expect(url.pathname).toMatch(SWAGGER_PATH);
        expect(url.searchParams.get("tag")).toBe(flowName);
        // The page renders the flow: a login-page or 401 body would not show it
        await expect(swagger.getByText(flowName).first()).toBeVisible({ timeout: SWAGGER_TIMEOUT });
        await swagger.close();
      } finally {
        await app.toolbar.button("delete").click();
        await confirmDelete(page);
      }
    });
  }
});
