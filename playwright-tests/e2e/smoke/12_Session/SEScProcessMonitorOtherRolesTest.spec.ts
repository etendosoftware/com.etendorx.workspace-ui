import type { Response } from "@playwright/test";
import { expect, test } from "../../support/fixtures";

const PROCESS_MONITOR = /\/api\/erp\/meta\/process-monitor\?/;
/** The first list the header asks for once it starts for a role: it has no cursor yet. */
const FIRST_LIST = /\/api\/erp\/meta\/process-monitor\?limit=/;
const INDICATOR = "IconButton__process-monitor";
const INDICATOR_TIMEOUT = 20_000;

/**
 * The background process indicator of the header works for every role that can open the Process Monitor window, not
 * only System Administrator (ETC-59). The monitor refused to read the data of a process (its name and background flag)
 * to a role that reads an AD_Process only through its id, answered 403, and the new UI took it for a role without
 * access: it hid the indicator and left an error in the console of every page load. Read-only: nothing is scheduled
 * nor run.
 */
test.describe("Session - the process monitor of the header for a role that is not System Administrator @smoke @session", () => {
  test("F&B International Group Admin gets the background processes and sees the indicator, with no failed request", async ({
    app,
    data,
    page,
  }) => {
    const monitor: Response[] = [];
    const failed: string[] = [];
    page.on("response", (response) => {
      if (PROCESS_MONITOR.test(response.url())) monitor.push(response);
      // Copilot is an optional module: the base has none, for any role
      if (response.url().includes("/api/") && response.status() >= 400 && !response.url().includes("/copilot/")) {
        failed.push(`${response.status()} ${response.request().method()} ${response.url()}`);
      }
    });

    // The indicator of the previous role is already on screen: what proves the new role is the answer to its first list
    const firstList = page.waitForResponse((response) => FIRST_LIST.test(response.url()), {
      timeout: INDICATOR_TIMEOUT,
    });
    await app.auth.switchProfile({ roleName: data.ROLE.FB_INTERNATIONAL_GROUP_ADMIN.name });
    const answer = await firstList;

    await expect(page.getByTestId(INDICATOR)).toBeVisible({ timeout: INDICATOR_TIMEOUT });
    expect(monitor.length, "the header never asked for the background processes").toBeGreaterThan(0);
    expect(monitor.map((response) => response.status())).not.toContain(403);
    expect(answer.status()).toBe(200);
    const body = await answer.json();
    expect(Array.isArray(body.executions)).toBe(true);
    // What the indicator is built from: the flag of the process, which the role could not read
    for (const execution of body.executions) {
      expect(execution.background, `execution ${execution.id} is not of a background process`).toBe(true);
      expect(execution.processName).toBeTruthy();
    }
    expect(failed, "requests of the page that failed").toEqual([]);
  });
});
