import type { Locator } from "@playwright/test";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS } from "../../support/registry/windows";

const BP_WITHDRAWAL = "BPW";
const AMOUNT = 1.37;
const PROCESS = "Process";
const REACTIVATE = "Reactivate";
const SETTLE_TIMEOUT = 20_000;
/** The balance is the figure right before the currency in the row of the account: "-86,064.49", "EUR". */
const CURRENCY = "EUR";

/** The current balance of the account as its row shows it, as a number; NaN while the row is being loaded. */
async function shownBalance(app: App, row: Locator): Promise<number> {
  const cells = await app.grid.cellTexts(row);
  const balance = cells[cells.indexOf(CURRENCY) - 1];
  return balance ? Number(balance.replaceAll(",", "")) : Number.NaN;
}

/**
 * A process run on a transaction changes the current balance of its account, and the account shows the new value at
 * once, as in Classic, without refreshing the window (ETC-58). Process runs on a Classic page: the transaction was
 * refreshed after it, but not its parent. The spec creates its own transaction, reactivates it and deletes it.
 */
test.describe("Financial Account - a process on a transaction refreshes the account @smoke", () => {
  let transactionId: string | undefined;

  test.afterEach(async ({ api }) => {
    if (transactionId) {
      await api.remove(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, transactionId);
      transactionId = undefined;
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
    const account = data.FINANCIAL_ACCOUNT.SPAIN_BANK;
    const description = data.uniqueValue("FINg");
    const today = new Date().toISOString().slice(0, 10);
    const transaction = await api.add(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, {
      organization: data.ORGANIZATION_ID.SPAIN,
      account: account.id,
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
    transactionId = String(transaction.id);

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
