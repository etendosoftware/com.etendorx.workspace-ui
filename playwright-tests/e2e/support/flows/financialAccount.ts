import type { Locator } from "@playwright/test";
import type { App } from "../components";

/** The balance is the figure right before the currency in the row of the account: "-86,064.49", "EUR". */
const CURRENCY = "EUR";

/** The current balance of the account as its row shows it, as a number; NaN while the row is being loaded. */
export async function shownBalance(app: App, row: Locator): Promise<number> {
  const cells = await app.grid.cellTexts(row);
  const balance = cells[cells.indexOf(CURRENCY) - 1];
  return balance ? Number(balance.replaceAll(",", "")) : Number.NaN;
}
