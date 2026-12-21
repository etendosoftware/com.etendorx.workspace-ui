import { MATCH_ROW_ACTION } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { createStatement, openAccount, removeStatementAccount } from "../../support/flows/bankStatement";
import { createFinancialAccount } from "../../support/flows/financialAccount";
import { ORGANIZATION_ID } from "../../support/registry/data";

const ADD_TITLE = "Add new transaction";
const ORGANIZATION = "Organization";
const AMOUNT = 1.23;
const SPAIN = { id: ORGANIZATION_ID.SPAIN, name: "Spain" };
/** The organization of the account and the ones below it. */
const ACCOUNT_ORGANIZATIONS = [
  { id: ORGANIZATION_ID.MAIN, name: "Main" },
  SPAIN,
  { id: ORGANIZATION_ID.USA, name: "USA" },
];

/**
 * The options of the selectors of a process come from the record it was opened from, whatever its parameters hold
 * (ETC-95). Add Transaction offers the organizations of the account and the ones below it, so the spec needs an
 * account of an organization with others below: it creates its own in Main, with a statement of one line, and
 * removes both. Nothing is executed in Add Transaction.
 */
test.describe("Financial Account - the selectors of Add Transaction keep the context of the account @smoke", () => {
  let account: { id: string; name: string } | undefined;

  test.afterEach(async ({ app, page }) => {
    if (!account) return;
    // Match Statement is still open, wherever the test ended, and covers the window
    await page.reload();
    await removeStatementAccount(app, account, account.name);
    account = undefined;
  });

  test("Organization offers the same organizations after choosing another one and after clearing it", async ({
    app,
    api,
    data,
  }) => {
    test.setTimeout(240_000);
    const { matchStatement } = app;
    const name = data.uniqueValue("FINi Account");
    const organizationId = data.ORGANIZATION_ID.MAIN;
    const id = await createFinancialAccount(api, name, {
      organization: organizationId,
      matchingAlgorithm: data.MATCHING_ALGORITHM_ID.STANDARD,
    });
    account = { id, name };
    await openAccount(app, name);
    // The statement and its line are named after the account
    await createStatement(app, { id, organizationId }, name, [
      { reference: name, amount: AMOUNT, withoutGLItem: true },
    ]);

    await openAccount(app, name);
    await app.toolbar.process("Match Statement");
    await matchStatement.answerAlgorithmPrompt(false);
    const line = app.grid.rowWithCell(String(-AMOUNT), matchStatement.modal);
    await matchStatement.openFromRow(line, MATCH_ROW_ACTION.ADD);
    await expect(matchStatement.nestedTitle).toHaveText(ADD_TITLE);
    await app.field.expectOptions(ORGANIZATION, ACCOUNT_ORGANIZATIONS);

    await app.field.selectById(ORGANIZATION, SPAIN.id);
    await app.field.expectToContain(ORGANIZATION, SPAIN.name);
    await app.field.expectOptions(ORGANIZATION, ACCOUNT_ORGANIZATIONS);

    await app.field.clearSelection(ORGANIZATION);
    await app.field.expectOptions(ORGANIZATION, ACCOUNT_ORGANIZATIONS);
  });
});
