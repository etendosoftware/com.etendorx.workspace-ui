import type { Locator, Page } from "@playwright/test";
import type { ApiData } from "../../support/api/ApiData";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS } from "../../support/registry/windows";

const SOURCE = "Spain Bank";
const DESTINATION = "Spain Cashbook";
const DESTINATION_OPTION = "Spain Cashbook - EUR";
const AMOUNT = 1.01;
const SETTLE_TIMEOUT = 20_000;
/** The balance is the figure right before the currency in the row of the account: "-86,064.49", "EUR". */
const CURRENCY = "EUR";
const REACTIVATE = "Reactivate";

/** The current balance of the account as its row shows it, as a number; NaN while the row is being loaded. */
async function shownBalance(app: App, row: Locator): Promise<number> {
  const cells = await app.grid.cellTexts(row);
  const balance = cells[cells.indexOf(CURRENCY) - 1];
  return balance ? Number(balance.replaceAll(",", "")) : Number.NaN;
}

/**
 * Funds Transfer runs from the header of the account and changes the balance of two accounts, which show the new
 * value at once, without refreshing the window: the processes of a header already refreshed it, and the refresh of
 * the parents after a process of a child tab (ETC-58) must not change that. The transfer creates two linked
 * transactions, so they are reactivated and removed in the order that allows it: the deposit first, which points to
 * the withdrawal as its origin.
 */
test.describe("Financial Account - Funds Transfer refreshes the balance of both accounts @smoke", () => {
  let description: string | undefined;

  /** Reactivates and deletes what the transfer created, with the page still open (it also runs after a timeout). */
  async function removeTransfer(app: App, api: ApiData, page: Page, text: string): Promise<void> {
    const created = await api.fetch(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, {
      criteria: [{ fieldName: "description", operator: "equals", value: text }],
    });
    // The deposit points to the withdrawal as its origin: it goes first
    const deposits = created.filter((record) => Number(record.depositAmount) > 0);
    const withdrawals = created.filter((record) => Number(record.depositAmount) === 0);
    for (const [account, records] of [
      [DESTINATION, deposits],
      [SOURCE, withdrawals],
    ] as const) {
      for (const record of records) {
        if (record.processed) {
          await app.sidebar.navigateTo("financialAccount");
          await app.grid.filter("Name", account);
          await app.grid.selectRow(account);
          await app.tabs.open("Transaction");
          const tab = page.getByTestId(`Tab__${TABS.FINANCIAL_ACCOUNT_TRANSACTION}`);
          await app.grid.filter("Description", text, tab);
          await app.grid.setRowSelected(app.grid.rowWithCell(text, tab), true);
          await app.toolbar.inTab(TABS.FINANCIAL_ACCOUNT_TRANSACTION).process(REACTIVATE);
          await app.processModal.waitForLegacy();
          await app.processModal.confirm();
          await app.processModal.expectSuccess();
          await app.processModal.finishLegacy();
        }
        await api.remove(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, String(record.id));
      }
    }
  }

  test.afterEach(async ({ app, api, page }) => {
    if (description) {
      await removeTransfer(app, api, page, description);
      description = undefined;
    }
  });

  test("the source loses the amount and the destination gets it, without refreshing the window", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(360_000);
    description = data.uniqueValue("FINh");
    await app.sidebar.navigateTo("financialAccount");
    await app.grid.filter("Name", "Spain");
    const source = app.grid.rowWithCell(SOURCE);
    const destination = app.grid.rowWithCell(DESTINATION);
    const sourceBefore = await shownBalance(app, source);
    const destinationBefore = await shownBalance(app, destination);
    await app.grid.setRowSelected(source, true);

    await app.toolbar.process("Funds Transfer");
    await app.processModal.expectTitle("Funds Transfer");
    await app.field.select("Deposit To", DESTINATION_OPTION, { search: DESTINATION });
    await app.field.select("GL Item", data.GL_ITEM.SALARIES.name);
    await app.field.fill("Deposit Amount", String(AMOUNT));
    // The description has no accessible label: its input is found by its name
    await app.processModal.root.locator('input[name="Description"]').fill(description);
    await app.processModal.execute();
    await expect(page.getByText(/Transfer Funds process completed successfully/)).toBeVisible({ timeout: 60_000 });

    await expect
      .poll(() => shownBalance(app, source), { timeout: SETTLE_TIMEOUT, message: "the balance of the source" })
      .toBeCloseTo(sourceBefore - AMOUNT, 2);
    await expect
      .poll(() => shownBalance(app, destination), {
        timeout: SETTLE_TIMEOUT,
        message: "the balance of the destination",
      })
      .toBeCloseTo(destinationBefore + AMOUNT, 2);
  });
});
