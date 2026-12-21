import type { Page } from "@playwright/test";
import type { ApiData } from "../../support/api/ApiData";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { createFinancialAccount, removeTransaction, shownBalance } from "../../support/flows/financialAccount";
import { DATASOURCE } from "../../support/registry/datasources";

const AMOUNT = 1.01;
const SETTLE_TIMEOUT = 20_000;

/**
 * Funds Transfer runs from the header of the account and changes the balance of two accounts, which show the new
 * value at once, without refreshing the window: the processes of a header already refreshed it, and the refresh of
 * the parents after a process of a child tab (ETC-58) must not change that. The transfer creates two linked
 * transactions, so they are reactivated and removed in the order that allows it: the deposit first, which points to
 * the withdrawal as its origin. The spec works on two accounts of its own, removed at the end: the balance of the
 * accounts of the sample data moves with the specs that run side by side.
 */
test.describe("Financial Account - Funds Transfer refreshes the balance of both accounts @smoke", () => {
  let description: string | undefined;
  let accountIds: string[] = [];
  let names: { source: string; destination: string } | undefined;

  /** Reactivates and deletes what the transfer created, with the page still open (it also runs after a timeout). */
  async function removeTransfer(
    app: App,
    api: ApiData,
    page: Page,
    text: string,
    names: { source: string; destination: string }
  ): Promise<boolean> {
    let allRemoved = true;
    const created = await api.fetch(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, {
      criteria: [{ fieldName: "description", operator: "equals", value: text }],
    });
    // The deposit points to the withdrawal as its origin: it goes first
    const deposits = created.filter((record) => Number(record.depositAmount) > 0);
    const withdrawals = created.filter((record) => Number(record.depositAmount) === 0);
    for (const [account, records] of [
      [names.destination, deposits],
      [names.source, withdrawals],
    ] as const) {
      for (const record of records) {
        const removed = await removeTransaction(app, api, page, account, {
          id: String(record.id),
          description: text,
          processed: Boolean(record.processed),
          posted: String(record.posted),
        });
        allRemoved = allRemoved && removed;
      }
    }
    return allRemoved;
  }

  test.afterEach(async ({ app, api, page }) => {
    // A posted transaction stays, and its account with it: an account with transactions cannot be deleted
    let allRemoved = !description;
    try {
      if (description && names) {
        allRemoved = await removeTransfer(app, api, page, description, names);
      }
    } finally {
      description = undefined;
      if (allRemoved) {
        for (const id of accountIds) {
          await api.remove(DATASOURCE.FINANCIAL_ACCOUNT, id);
        }
      }
      accountIds = [];
    }
  });

  test("the source loses the amount and the destination gets it, without refreshing the window", async ({
    app,
    api,
    data,
    page,
  }) => {
    test.setTimeout(360_000);
    description = data.uniqueValue("FINh");
    const prefix = data.uniqueValue("FINh Account");
    const sourceName = `${prefix} source`;
    const destinationName = `${prefix} destination`;
    names = { source: sourceName, destination: destinationName };
    accountIds = [await createFinancialAccount(api, sourceName), await createFinancialAccount(api, destinationName)];
    await app.sidebar.navigateTo("financialAccount");
    await app.grid.filter("Name", prefix);
    const source = app.grid.rowWithCell(sourceName);
    const destination = app.grid.rowWithCell(destinationName);
    const sourceBefore = await shownBalance(app, source);
    const destinationBefore = await shownBalance(app, destination);
    await app.grid.setRowSelected(source, true);

    await app.toolbar.process("Funds Transfer");
    await app.processModal.expectTitle("Funds Transfer");
    const destinationOption = `${destinationName} - EUR`;
    await app.field.expectSearchedOptions("Deposit To", prefix, [destinationOption]);
    await app.field.select("Deposit To", destinationOption, { search: destinationName });
    // The accounts offered leave out the one the process was opened from, also once another is chosen (ETC-95)
    await app.field.expectSearchedOptions("Deposit To", prefix, [destinationOption]);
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
