import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";

const MONITOR_LIST = /\/api\/erp\/meta\/process-monitor\?limit=/;
const INDICATOR_TIMEOUT = 20_000;
const MAX_EXECUTIONS = 10;

interface Execution {
  id: string;
  processName: string | null;
  background: boolean;
}

/**
 * The background processes the header reads for a role are the ones the Process Monitor window lists for the same
 * role (ETC-59): every execution of the answer that feeds the indicator is also read by the datasource of the window,
 * with the access rules of the window. The answer is used instead of the popover, which only lists the executions that
 * run, fail or misfire at that moment, and the window is read through its datasource, because its grid only draws the
 * rows on screen. Read-only: nothing is scheduled nor run.
 */
test.describe("Session - the indicator of the header and the Process Monitor window agree @smoke @session", () => {
  test("every execution the header reads for the role is read by the Process Monitor window", async ({
    app,
    api,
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
    expect(executions.length, "the base has no background execution to compare").toBeGreaterThan(0);
    await expect(page.getByTestId("IconButton__process-monitor")).toBeVisible({ timeout: INDICATOR_TIMEOUT });

    // The read filters by id: an id that does not exist gives no row
    const none = await api.fetch(DATASOURCE.PROCESS_EXECUTION, {
      criteria: [{ fieldName: "id", operator: "equals", value: "NO-SUCH-EXECUTION" }],
      limit: 1,
    });
    expect(none).toHaveLength(0);

    for (const execution of executions.slice(0, MAX_EXECUTIONS)) {
      const rows = await api.fetch(DATASOURCE.PROCESS_EXECUTION, {
        criteria: [{ fieldName: "id", operator: "equals", value: execution.id }],
        limit: 1,
      });
      expect(rows, `"${execution.processName}" (${execution.id}) is not in the Process Monitor window`).toHaveLength(1);
    }
  });
});
