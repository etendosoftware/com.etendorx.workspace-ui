import type { SavedRecord } from "../../support/api/ApiData";
import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";
import { runAndWaitForResponse } from "../../support/wait";

const VALUED_STOCK_REPORT = "Valued Stock Report";
const ORGANIZATION = "Organization";
/** The handler the Organization change of Valued Stock Report calls: only its module script sends it. */
const ORGANIZATION_HANDLER = /AddPaymentOrganizationActionHandler/;
const VALIDATE_COSTING_RULE = "Validate Costing Rule";
/** Beginning of the `CostingRuleHelp` message the onLoad of Validate Costing Rule shows. */
const COSTING_RULE_HELP = "Validate and initialize the Costing Rule";
/** Two organizations of the sample client. */
const ORGANIZATIONS = ["USA", "Spain"];
const RESULT_TIMEOUT = 30_000;

let costingRule: SavedRecord | undefined;

// Removed while the page is still open, also when the test failed or timed out: the rule is never validated.
test.afterEach(async ({ api }) => {
  if (costingRule) {
    await api.remove(DATASOURCE.COSTING_RULE, costingRule.id);
    costingRule = undefined;
  }
});

/**
 * Process hooks delivered by module files (ETC-86): the New UI JavaScript of these processes is no longer stored in
 * the dictionary, but in `web/<javaPackage>/newui/` of the module that owns them, loaded once per session from
 * `/meta/ui-extensions` and bound by the function name Classic stores for each hook.
 */
test.describe("Process hooks from module files @regression @process", () => {
  // The sample client keeps no currency on its organizations, so the handler cannot answer one there (as in Classic):
  // the request the hook sends for each organization is what proves the module function ran.
  test("Valued Stock Report runs its organization change from the module file (parameter change by Classic name)", async ({
    app,
    page,
  }) => {
    await app.sidebar.search("valued stock");
    await page.getByRole("button", { name: VALUED_STOCK_REPORT }).first().click();
    await expect(app.field.selector(ORGANIZATION)).toBeVisible({ timeout: RESULT_TIMEOUT });

    const sentOrganizations: string[] = [];
    for (const organization of ORGANIZATIONS) {
      const response = await runAndWaitForResponse(
        page,
        (candidate) => ORGANIZATION_HANDLER.test(candidate.url()),
        () => app.field.select(ORGANIZATION, organization)
      );
      sentOrganizations.push(String(response.request().postDataJSON()?.organization ?? ""));
    }

    expect(
      sentOrganizations.every((id) => /^[0-9A-F]{32}$/.test(id)),
      String(sentOrganizations)
    ).toBe(true);
    expect(new Set(sentOrganizations).size).toBe(ORGANIZATIONS.length);
  });

  test("Validate Costing Rule shows its help when it opens (process onLoad by Classic name)", async ({ app, api }) => {
    const [validated] = await api.fetch(DATASOURCE.COSTING_RULE, {
      criteria: [{ fieldName: "validated", operator: "equals", value: true }],
      limit: 1,
    });
    expect(validated, "the sample client has no costing rule to copy").toBeDefined();
    // A year of its own identifies the rule in the grid (mid-year, so no time zone moves it to another year); a
    // rule not validated yet offers the process.
    const year = 2100 + (Date.now() % 800);
    costingRule = await api.add(DATASOURCE.COSTING_RULE, {
      organization: validated.organization,
      costingAlgorithm: validated.costingAlgorithm,
      startingDate: `${year}-06-15T12:00:00`,
    });

    await app.sidebar.navigateTo("costingRules");
    await app.grid.selectRow(new RegExp(`\\b${year}\\b`));
    await app.toolbar.process(VALIDATE_COSTING_RULE);

    await expect(app.processModal.messageBar).toContainText(COSTING_RULE_HELP, { timeout: RESULT_TIMEOUT });
    await app.processModal.close();
  });
});
