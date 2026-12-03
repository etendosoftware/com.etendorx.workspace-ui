import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { createFinancialAccount, removeTransaction, shownBalance } from "../../support/flows/financialAccount";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS } from "../../support/registry/windows";

const BP_WITHDRAWAL = "BPW";
const AMOUNT = 1.37;
const PROCESS = "Process";
const REACTIVATE = "Reactivate";
const SETTLE_TIMEOUT = 20_000;
/**
 * A process run on a transaction changes the current balance of its account, and the account shows the new value at
 * once, as in Classic, without refreshing the window (ETC-58). Process runs on a Classic page: the transaction was
 * refreshed after it, but not its parent. The spec creates its own account and transaction, reactivates the
 * transaction and deletes both: the balance of an account of the sample data moves with the specs that run side by
 * side, so the figure checked here would not be only its own.
 */
test.describe("Financial Account - a process on a transaction refreshes the account @smoke", () => {
  let accountId: string | undefined;
  let accountName: string | undefined;
  let description: string | undefined;

  /**
   * Leaves nothing behind, in whatever state the spec ended. The accounting of the server posts a processed
   * transaction on its own a short time after, and a posted one stays (with its account, which cannot be deleted
   * with transactions): it must not hide the failure that left it processed.
   */
  test.afterEach(async ({ app, api, page }) => {
    let removed = !description;
    try {
      if (description && accountName) {
        const [transaction] = await api.fetch(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, {
          criteria: [{ fieldName: "description", operator: "equals", value: description }],
        });
        removed = !transaction;
        if (transaction) {
          removed = await removeTransaction(app, api, page, accountName, {
            id: String(transaction.id),
            description,
            processed: Boolean(transaction.processed),
            posted: String(transaction.posted),
          });
        }
      }
    } finally {
      description = undefined;
      if (accountId && removed) {
        await api.remove(DATASOURCE.FINANCIAL_ACCOUNT, accountId);
      }
      accountId = undefined;
    }
  });

  async function run(app: App, tabId: string, process: string): Promise<void> {
    await app.toolbar.inTab(tabId).process(process);
    await app.processModal.waitForLegacy();
    await app.processModal.confirm();
    await app.processModal.expectSuccess();
    await app.processModal.finishLegacy();
  }

  test("Process lowers the balance of the account and Reactivate gives it back, without refreshing", async ({
    app,
    api,
    data,
    page,
  }) => {
    test.setTimeout(240_000);
    const account = { name: data.uniqueValue("FINg Account") };
    accountName = account.name;
    accountId = await createFinancialAccount(api, account.name);
    description = data.uniqueValue("FINg");
    const today = new Date().toISOString().slice(0, 10);
    await api.add(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, {
      organization: data.ORGANIZATION_ID.SPAIN,
      account: accountId,
      transactionType: BP_WITHDRAWAL,
      gLItem: data.GL_ITEM.SALARIES.id,
      lineNo: 9_990,
      transactionDate: today,
      dateAcct: today,
      currency: data.CURRENCY_ID.EUR,
      paymentAmount: AMOUNT,
      depositAmount: 0,
      description,
    });

    await app.sidebar.navigateTo("financialAccount");
    await app.grid.filter("Name", account.name);
    await app.grid.selectRow(account.name);
    const accountRow = app.grid.rowWithCell(account.name);
    const before = await shownBalance(app, accountRow);

    await app.tabs.open("Transaction");
    const tab = page.getByTestId(`Tab__${TABS.FINANCIAL_ACCOUNT_TRANSACTION}`);
    await app.grid.filter("Description", description, tab);
    await app.grid.setRowSelected(app.grid.rowWithCell(description, tab), true);

    await run(app, TABS.FINANCIAL_ACCOUNT_TRANSACTION, PROCESS);
    await expect
      .poll(() => shownBalance(app, accountRow), { timeout: SETTLE_TIMEOUT, message: "the balance after Process" })
      .toBeCloseTo(before - AMOUNT, 2);

    await run(app, TABS.FINANCIAL_ACCOUNT_TRANSACTION, REACTIVATE);
    await expect
      .poll(() => shownBalance(app, accountRow), { timeout: SETTLE_TIMEOUT, message: "the balance after Reactivate" })
      .toBeCloseTo(before, 2);
  });
});
