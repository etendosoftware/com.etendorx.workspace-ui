import { expect, test } from "../../support/fixtures";
import { watchPage } from "../../support/flows/processMonitor";

/** A role of the sample data that has neither the Process Monitor nor the Process Request window. */
const ROLE_WITHOUT_MONITOR = "F&B España, S.A - Sales";
const INDICATOR = "IconButton__process-monitor";
const MENU = /\/api\/erp\/meta\/menu/;
const RECENT_ITEMS = /\/api\/erp\/meta\/recent-items/;

/**
 * A role that cannot open the Process Monitor window never asks for the background processes, so its page loads leave
 * no 403 (ETC-59): the menu of the role tells the header it has no monitor and the indicator stays hidden. Read-only.
 */
test.describe("Session - a role without the process monitor does not ask for it @smoke @session", () => {
  test("the indicator is hidden and no request fails in the page load", async ({ app, page }) => {
    const { monitor, failed } = watchPage(page);

    await app.auth.switchProfile({ roleName: ROLE_WITHOUT_MONITOR });
    expect(await app.auth.currentProfile()).toMatchObject({ role: ROLE_WITHOUT_MONITOR });
    await expect(page.getByTestId(INDICATOR)).toBeHidden();
    // What the previous role asked for as the profile changed does not count
    monitor.length = 0;
    failed.length = 0;

    // A new page load of the role: the poll of the monitor starts as soon as the header knows the role, so once the
    // page has loaded the menu and the recent items (what it asks for as it loads) it would already have asked
    const menu = page.waitForResponse((response) => MENU.test(response.url()));
    const recent = page.waitForResponse((response) => RECENT_ITEMS.test(response.url()));
    await page.reload();
    await Promise.all([menu, recent]);
    await expect(page.getByTestId(INDICATOR)).toBeHidden();

    expect(monitor.map((response) => `${response.status()} ${response.url()}`)).toEqual([]);
    expect(failed, "requests of the page that failed").toEqual([]);
  });
});
