import { expect, test } from "../../support/fixtures";
import type { SavedRecord } from "../../support/api/ApiData";
import {
  draftInvoiceFrom,
  fetchSampleInvoice,
  PROCESS_INVOICES_EXECUTION,
  wireProcessInvoicesButton,
} from "../../support/flows/salesInvoices";
import { answerWithJson } from "../../support/network";
import { DATASOURCE } from "../../support/registry/datasources";
import { ORGANIZATION_ID } from "../../support/registry/data";

/** Menu entry of the button: its list value, as in Classic. */
const COMPLETE = "Complete";
/** Start of the core message `InitBPCurrencyLnk`, whose link opens the business partner. */
const CURRENCY_MESSAGE = /Please initialize/;
/** Open windows, in the order of their tabs: the process runs from the last one and opens the first one. */
const OPEN_WINDOWS = ["Business Partner", "Goods Shipment", "Sales Invoice"];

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

  /**
   * The core has no process that opens another window, so the answers are simulated, as the ones of Create Order (a
   * quotation) and Cancel and Replace. Nothing reaches the server.
   */
  test("opens the window of a process, filtered or on a record with its own message", async ({
    app,
    api,
    data,
    page,
  }) => {
    const override = await wireProcessInvoicesButton(page, api);
    const customer = data.BUSINESS_PARTNER.CUSTOMER_A;
    const documentNo = data.uniqueValue("PRCn");
    invoice = await api.add(DATASOURCE.SALES_INVOICE, draftInvoiceFrom(await fetchSampleInvoice(api), documentNo));
    const runProcess = async (responseActions: unknown[]) => {
      const execution = await answerWithJson(page, PROCESS_INVOICES_EXECUTION, { responseActions });
      // By tab: the window in front before this one can still be on screen, with its own process menu
      await app.toolbar.inTab(DATASOURCE.SALES_INVOICE.tabId).process(COMPLETE);
      await app.processModal.execute();
      await app.processModal.waitForClose();
      expect(execution.sent, "the process was not executed").toBe(true);
    };

    await app.sidebar.navigateTo("businessPartner");
    await app.sidebar.navigateTo("goodsShipment");
    await app.sidebar.navigateTo("salesInvoice");
    expect(override.applied, "the Process Invoices field was not found in the window metadata").toBeGreaterThan(0);
    await app.grid.filter("Document No.", documentNo);
    await app.grid.setRowSelected(app.grid.rowWithCell(documentNo), true);

    await test.step("a filter: the window comes to the front with only its records", async () => {
      // As Create Order writes it: a group without `operator`
      const criteria = JSON.stringify({ criteria: [{ fieldName: "name", operator: "iEquals", value: customer.name }] });
      await runProcess([
        { smartclientSay: { message: "Records created<br>" } },
        { openDirectTab: { tabId: DATASOURCE.BUSINESS_PARTNER.tabId, command: "DEFAULT", criteria, wait: true } },
      ]);
      await app.toast.expectSuccess("Records created");
      await app.breadcrumb.waitFor("Business Partner");
      await expect(app.grid.rowWithCell(customer.name)).toBeVisible();
      await expect.poll(() => app.grid.shownCount()).toEqual({ count: 1, hasMore: false });
      expect(await app.windows.titles()).toEqual(OPEN_WINDOWS);
    });

    await test.step("a record: the result of the process and the message for the window are shown", async () => {
      await app.windows.switchTo("Sales Invoice");
      await runProcess([
        { showMsgInProcessView: { msgType: "success", msgText: "Record created", wait: true } },
        { openDirectTab: { tabId: DATASOURCE.BUSINESS_PARTNER.tabId, recordId: customer.id, wait: true } },
        { showMsgInView: { msgType: "success", msgText: "Message for the window" } },
      ]);
      await app.toast.expectSuccess("Record created");
      await app.toast.expectSuccess("Message for the window");
      await app.breadcrumb.waitFor(customer.name);
      expect(await app.windows.titles()).toEqual(OPEN_WINDOWS);
    });
  });
});
