import { expect, test } from "../../support/fixtures";

const INDICATOR = "IconButton__process-monitor";
const MONITOR_LIST = /\/api\/erp\/meta\/process-monitor\?limit=/;
const INDICATOR_TIMEOUT = 20_000;
const MAX_PROCESSES = 5;

interface Execution {
  id: string;
  processName: string | null;
  background: boolean;
}

/**
 * The background processes the header reads for a role are the ones the Process Monitor window lists for the same
 * role (ETC-59): every process of the answer that feeds the indicator has runs in the window. The answer is used
 * instead of the popover, which only lists the executions that run, fail or misfire at that moment and would leave
 * the test empty on a base whose scheduler has only succeeded. Read-only: nothing is scheduled nor run.
 */
test.describe("Session - the indicator of the header and the Process Monitor window agree @smoke @session", () => {
  test("every process the header reads for the role has runs in the Process Monitor window", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(180_000);
    const answered = page.waitForResponse((response) => MONITOR_LIST.test(response.url()), {
      timeout: INDICATOR_TIMEOUT,
    });
    await app.auth.switchProfile({ roleName: data.ROLE.FB_INTERNATIONAL_GROUP_ADMIN.name });
    const response = await answered;
    expect(response.status()).toBe(200);
    const { executions } = (await response.json()) as { executions: Execution[] };
    const names = [...new Set(executions.map((execution) => execution.processName).filter(Boolean))].slice(
      0,
      MAX_PROCESSES
    ) as string[];
    expect(names.length, "the base has no background execution to compare").toBeGreaterThan(0);

    await expect(page.getByTestId(INDICATOR)).toBeVisible({ timeout: INDICATOR_TIMEOUT });
    await page.getByTestId(INDICATOR).click();
    await page.getByTestId("process-monitor-popover").getByRole("button", { name: "Process Monitor" }).click();
    // The window lists the newest runs first, as the answer does: the processes of the answer are in its first rows
    for (const name of names) {
      await expect(app.grid.rowWithCell(name), `"${name}" has no run in the Process Monitor window`).toBeVisible({
        timeout: INDICATOR_TIMEOUT,
      });
    }
  });
});
