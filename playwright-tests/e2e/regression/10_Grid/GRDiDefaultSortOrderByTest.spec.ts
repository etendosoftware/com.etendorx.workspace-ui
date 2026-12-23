import type { ApiData } from "../../support/api/ApiData";
import { expect, test } from "../../support/fixtures";
import { TABS, WINDOW_IDS } from "../../support/registry/windows";
import {
  type GridPage,
  runAndCaptureGridFetch,
  runAndCaptureGridPage,
  runAndWaitForGridSortSave,
} from "../../support/wait";

/** Datasource params of the default sort (the tab order-by clause) and of a manual sort. */
const ORDER_BY = "_orderBy";
const SORT_BY = "_sortBy";
const NAME = "Name";
const COSTING = "Costing";
const AVERAGE_COST_TRANSACTIONS = "Average Cost Transactions";
const TRANSACTION = "Transaction";
const DESCRIPTION = "Description";
const DOCUMENT_NO = "Document No.";
const TRANSACTIONS = "Transactions";
const MOVEMENT_DATE = "Movement Date";
const PRICE = "Price";
const PRICE_LIST_VERSION = "Price List Version";
const INVOICE_DATE = "Invoice Date";
const CREATION_DATE = "Creation Date";
/**
 * Classic default sort of Product › Transactions (no order-by clause): the last grid field with a record sort
 * number, Movement Date, not the lowest one (Storage Bin).
 */
const TRANSACTIONS_DEFAULT_SORT = "movementDate";
/** Classic default sort of the Sales Invoice header (no order-by clause): its record sort number field. */
const SALES_INVOICE_DEFAULT_SORT = "documentNo";
/**
 * Classic default sort of Product › Price (no order-by clause): its identifier field, a reference, which is
 * sorted by the name it shows and not by its internal id.
 */
const PRICE_DEFAULT_SORT = "priceListVersion$_identifier";
/** Price list versions of the sample Final good A by name; by id they come in another order. */
const FINAL_GOOD_A_PRICES = ["21-04-2015", "Customer A", "Customer A USD 2014", "Customer B", "Sales"];
/** Sort stored by a version of the UI that could not tell the default sort from the one the user chose. */
const UNMARKED_SORT = { version: 1, visibility: {}, order: [], sorting: [{ id: CREATION_DATE, desc: true }] };
/** Ending date of the open average costing of the sample Laptop, the one its transactions belong to. */
// As the installation writes it (dateFormat.java: dd-MM-yyyy)
const OPEN_COSTING_ENDING_DATE = "31-12-9999";

/** Order-by clauses of the tabs (AD_Tab.HQLOrderByClause), sent untouched as in classic. */
const CLAUSE = {
  AVERAGE_COST_TRANSACTIONS: "trx.movementDate, trx.transactionProcessDate",
  FINANCIAL_ACCOUNT_TRANSACTION: "dateAcct, lineNo",
  PAYMENT_IN_HEADER: "-documentNo",
} as const;

/** Tabs whose sort the tests read or change: the grid saves it per user, so start and end from the default. */
const SORTED_TABS = [
  [WINDOW_IDS.PRODUCT, TABS.PRODUCT_AVERAGE_COST_TRANSACTIONS],
  [WINDOW_IDS.FINANCIAL_ACCOUNT, TABS.FINANCIAL_ACCOUNT_TRANSACTION],
  [WINDOW_IDS.PAYMENT_IN, TABS.PAYMENT_IN_HEADER],
  [WINDOW_IDS.PRODUCT, TABS.PRODUCT_TRANSACTIONS],
  [WINDOW_IDS.PRODUCT, TABS.PRODUCT_PRICE],
  [WINDOW_IDS.SALES_INVOICE, TABS.SALES_INVOICE_HEADER],
] as const;

test.beforeEach(({ api }) => api.resetGridConfigurations(SORTED_TABS));
test.afterEach(({ api }) => api.resetGridConfigurations(SORTED_TABS));

const rowIds = (rows: Record<string, unknown>[]) => rows.map((row) => String(row.id));

/**
 * The grid shows its rows in the order `sortBy` defines: the same page asked for again with that sort. Only the
 * rows of both answers count, as another spec can add a document in between.
 */
async function expectRowsSortedBy(api: ApiData, page: GridPage, sortBy: string): Promise<void> {
  const shown = rowIds(page.rows);
  const defined = rowIds(await api.fetchSortedBy(page, sortBy));
  const common = shown.filter((id) => defined.includes(id));
  expect(common.length, "the grid needs several rows to check their order").toBeGreaterThan(1);
  expect(common).toEqual(defined.filter((id) => shown.includes(id)));
}

/**
 * Default sort of a grid as classic (ETP-4641, ETC-96): the whole tab order-by clause travels as `_orderBy` and
 * `_sortBy` only carries a manual sort, which takes precedence; a tab without a clause is sorted by the classic
 * default field (`OBViewGridComponent.getSortField`). Read-only, on sample data.
 */
test.describe("Grid - default sort as classic @regression @grid", () => {
  test("loads a query-based tab sorted by a multi-column clause of aliases", async ({ app, data, page }) => {
    const product = data.PRODUCT.LAPTOP;
    await app.sidebar.navigateTo("product");
    await app.grid.filter(NAME, product.name);
    await app.grid.selectRow(product.name);
    await app.tabs.open(COSTING);
    const costing = page.getByTestId(`Tab__${TABS.PRODUCT_COSTING}`);

    // The first child tab fetches its records when its parent is selected, before it is opened
    const params = await runAndCaptureGridFetch(page, TABS.PRODUCT_AVERAGE_COST_TRANSACTIONS, async () => {
      await app.grid.setRowSelected(app.grid.rowWithCell(OPEN_COSTING_ENDING_DATE, costing), true);
      await app.tabs.open(AVERAGE_COST_TRANSACTIONS);
    });

    expect(params[ORDER_BY]).toBe(CLAUSE.AVERAGE_COST_TRANSACTIONS);
    expect(params[SORT_BY]).toBeUndefined();
    // The server accepts the clause: the tab shows its transactions instead of an error
    const transactions = page.getByTestId(`Tab__${TABS.PRODUCT_AVERAGE_COST_TRANSACTIONS}`);
    await expect(app.grid.rows(transactions).first()).toBeVisible();
  });

  test("sends every column of the clause and lets a manual sort override it", async ({ api, app, data, page }) => {
    const account = data.FINANCIAL_ACCOUNT.ACCOUNTING_DOCUMENTS_DOLLAR;
    await app.sidebar.navigateTo("financialAccount");
    await app.grid.filter(NAME, account.name);

    const defaultPage = await runAndCaptureGridPage(page, TABS.FINANCIAL_ACCOUNT_TRANSACTION, async () => {
      await app.grid.selectRow(account.name);
      await app.tabs.open(TRANSACTION);
    });

    expect(defaultPage.params[ORDER_BY]).toBe(CLAUSE.FINANCIAL_ACCOUNT_TRANSACTION);
    expect(defaultPage.params[SORT_BY]).toBeUndefined();
    await expectRowsSortedBy(api, defaultPage, CLAUSE.FINANCIAL_ACCOUNT_TRANSACTION.replaceAll(" ", ""));

    const manualParams = await runAndCaptureGridFetch(page, TABS.FINANCIAL_ACCOUNT_TRANSACTION, () =>
      app.grid.sortBy(DESCRIPTION)
    );

    expect(manualParams[SORT_BY]).toBe("description");
    expect(manualParams[ORDER_BY]).toBe(CLAUSE.FINANCIAL_ACCOUNT_TRANSACTION);
  });

  test("shows the default descending sort on its column", async ({ app, page }) => {
    const params = await runAndCaptureGridFetch(page, TABS.PAYMENT_IN_HEADER, () =>
      app.sidebar.navigateTo("paymentIn")
    );

    expect(params[ORDER_BY]).toBe(CLAUSE.PAYMENT_IN_HEADER);
    expect(params[SORT_BY]).toBeUndefined();
    await expect(app.grid.sortIndicator(DOCUMENT_NO, "descending")).toBeVisible();
  });

  test("sorts a tab without an order-by clause by the classic default field", async ({ app, data, page }) => {
    const product = data.PRODUCT.LAPTOP;
    await app.sidebar.navigateTo("product");
    await app.grid.filter(NAME, product.name);

    const params = await runAndCaptureGridFetch(page, TABS.PRODUCT_TRANSACTIONS, async () => {
      await app.grid.selectRow(product.name);
      await app.tabs.open(TRANSACTIONS);
    });

    expect(params[SORT_BY]).toBe(TRANSACTIONS_DEFAULT_SORT);
    expect(params[ORDER_BY]).toBeUndefined();
    await expect(app.grid.sortIndicator(MOVEMENT_DATE, "ascending")).toBeVisible();
  });

  test("sorts a reference by the name it shows", async ({ app, data, page }) => {
    const product = data.PRODUCT.FINAL_GOOD_A;
    await app.sidebar.navigateTo("product");
    await app.grid.filter(NAME, product.name);

    const prices = await runAndCaptureGridPage(page, TABS.PRODUCT_PRICE, async () => {
      await app.grid.selectRow(product.name);
      await app.tabs.open(PRICE);
    });

    expect(prices.params[SORT_BY]).toBe(PRICE_DEFAULT_SORT);
    expect(prices.rows.map((row) => row[PRICE_DEFAULT_SORT])).toEqual(FINAL_GOOD_A_PRICES);
    await expect(app.grid.sortIndicator(PRICE_LIST_VERSION, "ascending")).toBeVisible();
  });

  test("keeps only a sort the user chose and goes back to the default one", async ({ api, app, page }) => {
    const loadInvoices = (action: () => Promise<unknown>) =>
      runAndCaptureGridPage(page, TABS.SALES_INVOICE_HEADER, action);
    const expectDefaultSort = async (invoices: GridPage) => {
      expect(invoices.params[SORT_BY]).toBe(SALES_INVOICE_DEFAULT_SORT);
      await expectRowsSortedBy(api, invoices, SALES_INVOICE_DEFAULT_SORT);
      await expect(app.grid.sortIndicator(DOCUMENT_NO, "ascending")).toBeVisible();
    };

    // A sort stored without knowing who chose it does not replace the default one
    await api.setGridConfiguration(WINDOW_IDS.SALES_INVOICE, TABS.SALES_INVOICE_HEADER, UNMARKED_SORT);
    await expectDefaultSort(await loadInvoices(() => app.sidebar.navigateTo("salesInvoice")));

    // The sort the user chooses is kept the next time the window loads, as classic
    await runAndWaitForGridSortSave(page, true, () => app.grid.sortBy(INVOICE_DATE));
    const reloaded = await loadInvoices(() => page.reload());
    expect(reloaded.params[SORT_BY]).toMatch(/invoiceDate$/);

    // Removing it goes back to the default sort, also after loading the window again
    await runAndWaitForGridSortSave(page, false, () => app.grid.removeSort(INVOICE_DATE));
    await expectDefaultSort(await loadInvoices(() => page.reload()));
  });
});
