import type { Locator, Page } from "@playwright/test";
import type { ApiData } from "../../support/api/ApiData";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import {
  createCompletedInvoices,
  fetchInvoice,
  fetchInvoiceSample,
  type InvoiceKind,
} from "../../support/flows/invoices";
import type * as sampleData from "../../support/registry/data";
import { TABS } from "../../support/registry/windows";
import { runAndWaitForResponse } from "../../support/wait";

type Data = typeof sampleData;

const DEFAULTS_URL = /DefaultsProcessActionHandler/;
const ADD_PAYMENT_HANDLER = /AddPaymentActionHandler/;
/** Success toast of Add Payment; the group is the number of the new payment. */
const CREATED_PAYMENT = /Created Payment:\s*(\d+)\./;
const ADD_PAYMENT = "Add Payment";
const RECEIVED_FROM = "Received From";
const PAYMENT_METHOD = "Payment Method";
const ACTION_REGARDING_DOCUMENT = "Action Regarding Document";
const LINE_AMOUNT = 'input[aria-label="Amount"]';
const ROW_SELECTION = "Toggle select row";
const BP_WITHDRAWAL = { value: "BPW", name: "BP Withdrawal" };
const INVOICE_NO = "Invoice No.";

/** What the dialog opened from each kind of invoice is: its window and the action that registers the payment. */
const KINDS = {
  sales: { window: "salesInvoice", sample: "SALES_INVOICE_PENDING", action: "PROCESS_RECEIVED_PAYMENTS" },
  purchase: { window: "purchaseInvoice", sample: "PURCHASE_INVOICE_PAID", action: "PROCESS_MADE_PAYMENTS" },
} as const;

/** The number in an amount field. */
/** Longest start two values share: the document numbers of one run differ only in their last characters. */
const commonPrefix = (first: string, second: string) => {
  let length = 0;
  while (length < first.length && first[length] === second[length]) length += 1;
  return first.slice(0, length);
};
const amountOf = (input: Locator) => async () => Number((await input.inputValue()).replaceAll(",", ""));

/** The values Add Payment sends to its handler when it executes. */
interface AddPaymentParams {
  actual_payment: number;
  converted_amount: number | null;
  conversion_rate: number;
  issotrx: unknown;
  document_action: string;
  order_invoice: { _selection: Array<{ invoiceNo?: string; amount?: number }> };
}

/** Runs `action` and returns the `_params` of the Add Payment request it sends. */
async function captureAddPaymentParams(page: Page, action: () => Promise<void>): Promise<AddPaymentParams> {
  const request = page.waitForRequest((sent) => ADD_PAYMENT_HANDLER.test(sent.url()) && sent.method() === "POST");
  await action();
  const body = JSON.parse((await request).postData() ?? "{}");
  return body._params as AddPaymentParams;
}

/**
 * Opens Add Payment from a completed invoice of the spec and checks it opens as Classic: the pending amount of the
 * document is the Actual Payment and the document arrives selected with it, with no difference. Then executes it and
 * checks the payload the handler receives: the amounts, the conversion and the selected document.
 */
async function payInvoiceFromItsWindow(
  app: App,
  page: Page,
  data: Data,
  api: ApiData,
  kind: InvoiceKind
): Promise<void> {
  const config = KINDS[kind];
  const sample = await fetchInvoiceSample(api, kind, data.SAMPLE_DOCUMENT[config.sample]);
  const [invoice] = await createCompletedInvoices(api, sample, {
    documentNos: [data.uniqueValue("PRCl")],
    quantities: [3],
    processInvoicesId: data.PROCESS.PROCESS_INVOICES,
  });

  await app.sidebar.navigateTo(config.window);
  await app.grid.filter("Document No.", invoice.documentNo);
  await app.grid.openRowForm(app.grid.rowWithCell(invoice.documentNo));
  await runAndWaitForResponse(page, DEFAULTS_URL, () => app.toolbar.process(ADD_PAYMENT));

  // As Classic: the document's pending amount is distributed when the documents load, so it arrives selected
  // (a grid that loaded before the invoices one used to reset the amount to 0 and leave it unselected)
  const modal = app.processModal.root;
  const row = app.grid.rowWithCell(invoice.documentNo, modal);
  await expect(row.getByRole("checkbox", { name: ROW_SELECTION })).toBeChecked();
  await expect.poll(amountOf(row.locator(LINE_AMOUNT))).toBe(invoice.total);
  await expect.poll(amountOf(modal.locator('input[aria-label="Actual Payment"]'))).toBe(invoice.total);
  await expect(modal.locator('input[aria-label="There is a difference of"]')).toHaveValue("0.00");

  await app.field.select(ACTION_REGARDING_DOCUMENT, data.LIST_VALUE[config.action].name);
  const params = await captureAddPaymentParams(page, () => app.processModal.execute());

  // The payload the handler reads: the converted amount travels under its own name (it went as the conversion rate)
  expect(Number(params.actual_payment)).toBe(invoice.total);
  expect(params.converted_amount, "converted_amount is sent").not.toBeNull();
  expect(Number(params.converted_amount)).toBe(invoice.total);
  expect(Number(params.conversion_rate)).toBe(1);
  expect(params.issotrx).toBe(kind === "sales");
  expect(params.document_action).toBe(data.LIST_VALUE[config.action].id);
  const selected = params.order_invoice._selection.filter((document) => document.invoiceNo === invoice.documentNo);
  expect(selected).toHaveLength(1);
  expect(Number(selected[0].amount)).toBe(invoice.total);

  const paymentNumber = CREATED_PAYMENT.exec(await app.toast.successText(CREATED_PAYMENT))?.[1] ?? "";
  expect(paymentNumber).not.toBe("");
  const paid = await fetchInvoice(api, kind, invoice.record.id);
  expect(Number(paid.outstandingAmount), `invoice ${invoice.documentNo} still pending`).toBe(0);
}

/**
 * Add Payment is the core process whose behavior comes most from its module file (`newui/ob-aprm-addPayment.js`):
 * defaults, the load of three grids, distribution, selection, totals and the payload the process conversion builds.
 *
 * - Opened from a sales or a purchase invoice it opens as Classic: the document selected with its pending amount and
 *   no difference, whatever grid loads first. Executing it sends the amounts, the converted amount and the selected
 *   document the handler expects, and pays the invoice.
 * - Opened with the "+" of the Payment of a new transaction, picking the business partner reloads the documents with
 *   that partner's ones, and picking another one reloads them again.
 *
 * Each test creates and completes its own invoices (Process Invoices handler) and only looks at them.
 */
test.describe("Add Payment - opens, reloads and sends its data as Classic @regression @process", () => {
  test("from a sales invoice it opens with the invoice selected and sends what the handler expects", async ({
    app,
    api,
    data,
    page,
  }) => {
    await payInvoiceFromItsWindow(app, page, data, api, "sales");
  });

  test("from a purchase invoice it opens with the invoice selected and sends what the handler expects", async ({
    app,
    api,
    data,
    page,
  }) => {
    await payInvoiceFromItsWindow(app, page, data, api, "purchase");
  });

  test("the documents follow the business partner picked in Add Payment opened from a transaction", async ({
    app,
    api,
    data,
  }) => {
    const sample = await fetchInvoiceSample(api, "purchase", data.SAMPLE_DOCUMENT.PURCHASE_INVOICE_PAID);
    const [ofVendorA] = await createCompletedInvoices(api, sample, {
      documentNos: [data.uniqueValue("PRCl")],
      quantities: [1],
      processInvoicesId: data.PROCESS.PROCESS_INVOICES,
    });
    const [ofVendorB] = await createCompletedInvoices(api, sample, {
      documentNos: [data.uniqueValue("PRCl")],
      quantities: [2],
      processInvoicesId: data.PROCESS.PROCESS_INVOICES,
      partner: { id: data.BUSINESS_PARTNER.VENDOR_B.id, addressId: data.PARTNER_ADDRESS.VENDOR_B },
    });

    await app.sidebar.navigateTo("financialAccount");
    // The only match is selected by itself, with its tabs below (as Classic)
    await app.grid.filter("Name", data.FINANCIAL_ACCOUNT.SPAIN_BANK.name);
    await app.tabs.open("Transaction");
    await app.toolbar.inTab(TABS.FINANCIAL_ACCOUNT_TRANSACTION).newRecord();
    await app.field.pickWithKeyboard("Transaction Type", BP_WITHDRAWAL.value, {
      search: BP_WITHDRAWAL.name,
      fieldId: data.FIELD.FINANCIAL_ACCOUNT_TRANSACTION_TYPE,
    });
    await app.selectorModal(data.FIELD.FINANCIAL_ACCOUNT_TRANSACTION_PAYMENT).addButton.click();
    await app.processModal.expectTitle(ADD_PAYMENT);
    const modal = app.processModal.root;

    const vendorA = data.BUSINESS_PARTNER.VENDOR_A;
    await app.field.selectById(RECEIVED_FROM, vendorA.id, { search: vendorA.name });
    // The vendors keep pending invoices of earlier runs: only the two of this run, whichever the vendor
    await app.grid.filter(INVOICE_NO, commonPrefix(ofVendorA.documentNo, ofVendorB.documentNo), modal);
    await expect(app.grid.rowWithCell(ofVendorA.documentNo, modal)).toBeVisible();
    await expect(app.grid.rowWithCell(ofVendorB.documentNo, modal)).toHaveCount(0);

    const vendorB = data.BUSINESS_PARTNER.VENDOR_B;
    await app.field.selectById(RECEIVED_FROM, vendorB.id, { search: vendorB.name });
    // Picking Vendor B also takes its payment method ("4 (Spain)", which pays its invoices on completion) and filters
    // the documents by it, as Classic: the invoice of the spec is paid with "1 (Spain)", picked back in the dialog
    await app.field.selectById(PAYMENT_METHOD, data.PAYMENT_METHOD.SPAIN_1.id, {
      search: data.PAYMENT_METHOD.SPAIN_1.name,
      fieldId: data.PROCESS_PARAMETER.ADD_PAYMENT_PAYMENT_METHOD,
    });
    await expect(app.grid.rowWithCell(ofVendorB.documentNo, modal)).toBeVisible();
    await expect(app.grid.rowWithCell(ofVendorA.documentNo, modal)).toHaveCount(0);
    await app.processModal.close();
  });
});
