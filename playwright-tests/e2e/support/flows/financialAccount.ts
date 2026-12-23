import type { Locator, Page } from "@playwright/test";
import type { ApiData, RecordValues } from "../api/ApiData";
import type { App } from "../components";
import { CURRENCY_ID, ORGANIZATION_ID } from "../registry/data";
import { DATASOURCE } from "../registry/datasources";
import { TABS } from "../registry/windows";

/** The balance is the figure right before the currency in the row of the account: "-86,064.49", "EUR". */
const CURRENCY = "EUR";

/** The current balance of the account as its row shows it, as a number; NaN while the row is being loaded. */
export async function shownBalance(app: App, row: Locator): Promise<number> {
  const cells = await app.grid.cellTexts(row);
  const balance = cells[cells.indexOf(CURRENCY) - 1];
  return balance ? Number(balance.replaceAll(",", "")) : Number.NaN;
}

/**
 * Creates a bank account (EUR) of its own, of Spain unless `values` gives another organization. The balance of the accounts of the sample data moves with the
 * specs that run side by side, so a spec that checks a balance works on an account nobody else uses.
 * @returns the id of the account, to remove it when the spec ends.
 */
export async function createFinancialAccount(api: ApiData, name: string, values: RecordValues = {}): Promise<string> {
  const account = await api.add(DATASOURCE.FINANCIAL_ACCOUNT, {
    organization: ORGANIZATION_ID.SPAIN,
    currency: CURRENCY_ID.EUR,
    name,
    type: "B",
    initialBalance: 0,
    ...values,
  });
  return String(account.id);
}

const REACTIVATE = "Reactivate";

/** A transaction as the datasource returns it: what decides how it is removed. */
export interface TransactionToRemove {
  id: string;
  description: string;
  processed?: boolean;
  posted?: string;
}

/**
 * Deletes a transaction of an account, reactivating it first when it is processed.
 * The accounting of the server posts a processed transaction on its own a short time after, and a posted
 * transaction can be neither reactivated nor deleted without the accounting windows of Classic: it is left as it is.
 * @returns whether the transaction was deleted; false when it stayed because it was posted.
 */
export async function removeTransaction(
  app: App,
  api: ApiData,
  page: Page,
  accountName: string,
  transaction: TransactionToRemove
): Promise<boolean> {
  if (transaction.posted === "Y") {
    return false;
  }
  if (transaction.processed) {
    await app.sidebar.navigateTo("financialAccount");
    await app.grid.filter("Name", accountName);
    await app.grid.selectRow(accountName);
    await app.tabs.open("Transaction");
    const tab = page.getByTestId(`Tab__${TABS.FINANCIAL_ACCOUNT_TRANSACTION}`);
    await app.grid.filter("Description", transaction.description, tab);
    await app.grid.setRowSelected(app.grid.rowWithCell(transaction.description, tab), true);
    await app.toolbar.inTab(TABS.FINANCIAL_ACCOUNT_TRANSACTION).process(REACTIVATE);
    await app.processModal.waitForLegacy();
    await app.processModal.confirm();
    await app.processModal.expectSuccess();
    await app.processModal.finishLegacy();
  }
  await api.remove(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, transaction.id);
  return true;
}
