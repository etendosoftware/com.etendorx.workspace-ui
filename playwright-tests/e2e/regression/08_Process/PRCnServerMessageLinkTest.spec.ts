import { expect, test } from "../../support/fixtures";
import type { SavedRecord } from "../../support/api/ApiData";
import { draftInvoiceFrom, fetchSampleInvoice, wireProcessInvoicesButton } from "../../support/flows/salesInvoices";
import { DATASOURCE } from "../../support/registry/datasources";
import { ORGANIZATION_ID } from "../../support/registry/data";

/** Menu entry of the button: its list value, as in Classic. */
const COMPLETE = "Complete";
/** Start of the core message `InitBPCurrencyLnk`, whose link opens the business partner. */
const CURRENCY_MESSAGE = /Please initialize/;

let category: SavedRecord | undefined;
let partner: SavedRecord | undefined;
let invoice: SavedRecord | undefined;

// Removed while the page is still open, also when the test failed or timed out, and in this order: each
// record refers to the next one. The process fails, so the invoice is always a draft.
test.afterEach(async ({ api }) => {
  if (invoice) await api.remove(DATASOURCE.SALES_INVOICE, invoice.id);
  invoice = undefined;
  if (partner) await api.remove(DATASOURCE.BUSINESS_PARTNER, partner.id);
  partner = undefined;
  if (category) await api.remove(DATASOURCE.BUSINESS_PARTNER_CATEGORY, category.id);
  category = undefined;
});

/**
 * The server writes links to records in its messages (`onclick="OB.Utilities.openDirectTab(…)"`): the message shows
 * them and the click opens the record, as in Classic. Completing an invoice whose business partner has no
 * currency answers with one; the process and its answer are real.
 */
test.describe("Links inside server messages open the record @regression @process", () => {
  test("opens the business partner linked in the message of a failed process", async ({ app, api, data, page }) => {
    const override = await wireProcessInvoicesButton(page, api);
    const name = data.uniqueValue("PRCn");
    category = await api.add(DATASOURCE.BUSINESS_PARTNER_CATEGORY, {
      organization: ORGANIZATION_ID.SPAIN,
      searchKey: name,
      name,
    });
    partner = await api.add(DATASOURCE.BUSINESS_PARTNER, {
      organization: ORGANIZATION_ID.SPAIN,
      searchKey: name,
      name,
      businessPartnerCategory: category.id,
      currency: null,
    });
    const documentNo = data.uniqueValue("PRCn");
    invoice = await api.add(DATASOURCE.SALES_INVOICE, {
      ...draftInvoiceFrom(await fetchSampleInvoice(api), documentNo),
      businessPartner: partner.id,
    });

    await app.sidebar.navigateTo("salesInvoice");
    expect(override.applied, "the Process Invoices field was not found in the window metadata").toBeGreaterThan(0);
    await app.grid.filter("Document No.", documentNo);
    await app.grid.setRowSelected(app.grid.rowWithCell(documentNo), true);
    await app.toolbar.process(COMPLETE);
    await app.processModal.execute();

    await expect(app.processModal.root.getByText(CURRENCY_MESSAGE)).toBeVisible({ timeout: 30_000 });
    // The message waits for the user: only the click closes the process and opens the record
    await app.processModal.root.getByRole("button", { name, exact: true }).click();
    await app.processModal.waitForClose();
    await expect(app.windows.tab("Business Partner")).toBeVisible();
    await app.breadcrumb.waitFor(name);
  });
});
