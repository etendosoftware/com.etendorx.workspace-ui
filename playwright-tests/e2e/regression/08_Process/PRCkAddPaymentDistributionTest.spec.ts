import type { Locator } from "@playwright/test";
import type { ApiData, RecordValues, SavedRecord } from "../../support/api/ApiData";
import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";
import { runAndWaitForResponse } from "../../support/wait";

const DEFAULTS_URL = /DefaultsProcessActionHandler/;
const PROCESS_INVOICES_HANDLER = "com.smf.jobs.defaults.ProcessInvoices";
/** Success toast of Add Payment; the group is the number of the new payment. */
const CREATED_PAYMENT = /Created Payment:\s*(\d+)\./;
/** The actions of an outgoing payment: a sales invoice must never offer them. */
const MADE_PAYMENT_ACTION = /Made Payment/;
const LINE_AMOUNT = 'input[aria-label="Amount"]';
const ROW_SELECTION = "Toggle select row";
/** Header fields copied from the sample invoice: document type, business partner, prices and payment. */
const HEADER_FIELDS = [
  "organization",
  "documentType",
  "transactionDocument",
  "businessPartner",
  "partnerAddress",
  "priceList",
  "currency",
  "paymentTerms",
  "paymentMethod",
  "salesTransaction",
];
/** Line fields copied from the first line of the sample invoice: product, unit and tax. */
const LINE_FIELDS = ["organization", "product", "uOM", "tax"];
/**
 * Unit price of the lines: the totals stay under a thousand, so the amounts are typed and read without a grouping
 * separator.
 */
const UNIT_PRICE = 10;

/** The first record whose `field` equals `value`. */
async function fetchOne(
  api: ApiData,
  target: (typeof DATASOURCE)[keyof typeof DATASOURCE],
  field: string,
  value: string
): Promise<RecordValues> {
  const [record] = await api.fetch(target, { criteria: [{ fieldName: field, operator: "equals", value }], limit: 1 });
  expect(record, `no ${target.entity} with ${field} = ${value}`).toBeDefined();
  return record;
}

/** The values of `fields` in `record`. */
const pick = (record: RecordValues, fields: string[]): RecordValues =>
  Object.fromEntries(fields.map((field) => [field, record[field]]));

/** The longest start the two texts share. */
function commonPrefix(a: string, b: string): string {
  let length = 0;
  while (length < a.length && a[length] === b[length]) length += 1;
  return a.slice(0, length);
}

/** An amount as the grid and the totals show it. */
const shown = (amount: number) => amount.toFixed(2);

/** The sample invoice and its first line, whose fields the invoices of the spec copy. */
async function fetchSample(api: ApiData, documentNo: string): Promise<{ sample: RecordValues; line: RecordValues }> {
  const sample = await fetchOne(api, DATASOURCE.SALES_INVOICE, "documentNo", documentNo);
  const line = await fetchOne(api, DATASOURCE.SALES_INVOICE_LINE, "invoice", String(sample.id));
  return { sample, line };
}

/** Today, as the datasource takes a date. */
const today = () => new Date().toISOString().slice(0, 10);

/** A draft sales invoice of the sample's customer with one line of `quantity` units. */
async function addInvoice(
  api: ApiData,
  { sample, line }: { sample: RecordValues; line: RecordValues },
  documentNo: string,
  quantity: number
): Promise<SavedRecord> {
  const invoice = await api.add(DATASOURCE.SALES_INVOICE, {
    ...pick(sample, HEADER_FIELDS),
    documentNo,
    invoiceDate: today(),
    accountingDate: today(),
  });
  await api.add(DATASOURCE.SALES_INVOICE_LINE, {
    ...pick(line, LINE_FIELDS),
    invoice: invoice.id,
    lineNo: 10,
    invoicedQuantity: quantity,
    unitPrice: UNIT_PRICE,
    listPrice: UNIT_PRICE,
    standardPrice: UNIT_PRICE,
    lineNetAmount: UNIT_PRICE * quantity,
  });
  return invoice;
}

/** Completes the invoices through the handler of Process Invoices. */
async function completeInvoices(api: ApiData, processId: string, invoices: SavedRecord[]): Promise<void> {
  await api.runProcessAction(processId, PROCESS_INVOICES_HANDLER, {
    recordIds: invoices.map((invoice) => invoice.id),
    _entityName: "Invoice",
    _params: { DocAction: "CO", POReference: "", VoidDate: null, VoidAccountingDate: null },
    _buttonValue: "DONE",
  });
}

/** The grand total of a completed invoice. */
async function totalOf(api: ApiData, invoice: SavedRecord): Promise<number> {
  const completed = await fetchOne(api, DATASOURCE.SALES_INVOICE, "id", invoice.id);
  expect(completed.documentStatus, `invoice ${invoice.documentNo} was not completed`).toBe("CO");
  return Number(completed.grandTotalAmount);
}

/**
 * Add Payment of a sales invoice behaves as Classic when the Actual Payment changes: the amount is distributed over
 * the documents in the order of the grid, each one selected with what it takes, the Expected Payment follows the
 * selection and the totals leave no difference. The dialog only offers the actions of a received payment.
 *
 * The spec creates and completes three invoices of its own (through the handler of Process Invoices) and filters the
 * documents of the dialog to them, so the invoices of Customer A other specs create or pay never take part.
 *
 * Add Details of a Payment In distributes the amount of the payment when the documents load, as Classic, even when
 * an invoice has the number of the payment: only the record that launches the dialog arrives selected, matched by id.
 * The dialog opens on Actual Payment, which can be left unchanged without redistributing.
 *
 * A G/L item row keeps only one of Received In and Paid Out, as Classic: typing one zeroes the other, also on a row
 * the user is adding.
 */
test.describe("Add Payment - distribution of the actual payment @regression @process", () => {
  test("selects the invoices the actual payment covers and follows them in the totals", async ({
    app,
    api,
    data,
    page,
  }) => {
    const source = await fetchSample(api, data.SAMPLE_DOCUMENT.SALES_INVOICE_PENDING);
    const first = await addInvoice(api, source, data.uniqueValue("PRCk"), 1);
    const second = await addInvoice(api, source, data.uniqueValue("PRCk"), 2);
    // Not reached by the amount: the distribution deselects it right after selecting the second one
    const third = await addInvoice(api, source, data.uniqueValue("PRCk"), 3);
    await completeInvoices(api, data.PROCESS.PROCESS_INVOICES, [first, second, third]);
    const firstTotal = await totalOf(api, first);
    const secondTotal = await totalOf(api, second);
    await totalOf(api, third);
    // All of the first invoice and part of the second one
    const secondPart = Math.round((secondTotal / 2) * 100) / 100;
    const actualPayment = Math.round((firstTotal + secondPart) * 100) / 100;
    const firstNumber = String(first.documentNo);
    const secondNumber = String(second.documentNo);
    const thirdNumber = String(third.documentNo);

    await app.sidebar.navigateTo("salesInvoice");
    await app.grid.filter("Document No.", firstNumber);
    await app.grid.openRowForm(app.grid.rowWithCell(firstNumber));
    await runAndWaitForResponse(page, DEFAULTS_URL, () => app.toolbar.process("Add Payment"));
    // The action the dialog picks by itself when only one is available comes from the actions of a received payment
    await expect(app.field.selector("Action Regarding Document")).not.toContainText(MADE_PAYMENT_ACTION);

    const modal = app.processModal.root;
    await app.grid.filter("Invoice No.", commonPrefix(firstNumber, thirdNumber), modal);
    const firstRow = app.grid.rowWithCell(firstNumber, modal);
    const secondRow = app.grid.rowWithCell(secondNumber, modal);
    const thirdRow = app.grid.rowWithCell(thirdNumber, modal);
    await expect(thirdRow).toBeVisible();

    await app.field.fill("Actual Payment", shown(actualPayment));
    await page.keyboard.press("Tab");

    await expect(firstRow.getByRole("checkbox", { name: ROW_SELECTION })).toBeChecked();
    await expect(
      secondRow.getByRole("checkbox", { name: ROW_SELECTION }),
      "the remainder selects the next invoice"
    ).toBeChecked();
    await expect(thirdRow.getByRole("checkbox", { name: ROW_SELECTION })).not.toBeChecked();
    // The cell editor shows the plain number (11, 5.5), the totals the formatted amount
    const lineAmountOf = (row: Locator) => async () => Number(await row.locator(LINE_AMOUNT).inputValue());
    await expect.poll(lineAmountOf(firstRow)).toBe(firstTotal);
    await expect.poll(lineAmountOf(secondRow), "the second invoice takes the remainder").toBe(secondPart);
    await expect(modal.locator('input[aria-label="Expected Payment"]')).toHaveValue(shown(firstTotal + secondTotal));
    await expect(modal.locator('input[aria-label="Amount on Invoices and/or Orders"]')).toHaveValue(
      shown(actualPayment)
    );
    await expect(modal.locator('input[aria-label="There is a difference of"]')).toHaveValue("0.00");

    await app.field.selector("Action Regarding Document").click();
    const receivedAction = page.getByTestId(`OptionItem__${data.LIST_VALUE.PROCESS_RECEIVED_PAYMENTS.id}`);
    await expect(receivedAction).toBeVisible();
    const madePaymentActions = page.locator('[data-testid^="OptionItem__"]').filter({ hasText: MADE_PAYMENT_ACTION });
    await expect(madePaymentActions, "a sales invoice offers a made payment").toHaveCount(0);
    await receivedAction.click();
    await app.processModal.execute();

    const paymentNumber = CREATED_PAYMENT.exec(await app.toast.successText(CREATED_PAYMENT))?.[1] ?? "";
    expect(paymentNumber).not.toBe("");
    const pendingOf = async (invoice: SavedRecord) =>
      Number((await fetchOne(api, DATASOURCE.SALES_INVOICE, "id", invoice.id)).outstandingAmount);
    expect(await pendingOf(first)).toBe(0);
    expect(await pendingOf(second)).toBeCloseTo(secondTotal - secondPart, 2);
  });

  test("distributes the amount of a Payment In whose number an invoice also has", async ({ app, api, data, page }) => {
    const sharedNumber = data.SAMPLE_DOCUMENT.SALES_INVOICE_PENDING;
    const { sample } = await fetchSample(api, sharedNumber);
    // A payment and an invoice can share a document number: the payment takes the one of an old pending invoice of
    // Customer A, a row of the first page of documents, which must not be taken for the launching record. The amount
    // goes beyond that invoice, so taking it would leave a difference instead of distributing the rest.
    const amount = Number(sample.outstandingAmount) + 1;
    const payment = await api.add(DATASOURCE.PAYMENT_IN, {
      organization: sample.organization,
      documentType: data.DOCUMENT_TYPE.AR_RECEIPT.id,
      businessPartner: sample.businessPartner,
      paymentDate: today(),
      currency: sample.currency,
      amount,
      financialTransactionAmount: amount,
      financialTransactionConvertRate: 1,
      paymentMethod: data.PAYMENT_METHOD.SPAIN_1.id,
      account: data.FINANCIAL_ACCOUNT.SPAIN_BANK.id,
      receipt: true,
      status: "RPAP",
      documentNo: sharedNumber,
    });
    try {
      await app.sidebar.navigateTo("paymentIn");
      await app.grid.filter("Document No.", sharedNumber);
      await app.grid.openRowForm(app.grid.rowWithCell(sharedNumber));
      await runAndWaitForResponse(page, DEFAULTS_URL, () => app.toolbar.process("Add Details"));

      // As Classic, the amount of the payment is distributed when the documents load: none arrives selected
      const modal = app.processModal.root;
      await expect(app.grid.rowWithCell(sharedNumber, modal)).toBeAttached();
      const amountOnInvoices = modal.locator('input[aria-label="Amount on Invoices and/or Orders"]');
      await expect.poll(async () => Number((await amountOnInvoices.inputValue()).replaceAll(",", ""))).toBe(amount);
      await expect(modal.locator('input[aria-label="There is a difference of"]')).toHaveValue("0.00");
      // As Classic, the dialog of a receipt opens on Actual Payment, and leaving it unchanged distributes nothing again
      await expect(modal.locator('input[aria-label="Actual Payment"]')).toBeFocused();
      await page.keyboard.press("Tab");
      await expect.poll(async () => Number((await amountOnInvoices.inputValue()).replaceAll(",", ""))).toBe(amount);
      await app.processModal.close();
    } finally {
      await api.remove(DATASOURCE.PAYMENT_IN, payment.id);
    }
  });

  test("keeps only one of Received In and Paid Out in a G/L item row", async ({ app, api, data, page }) => {
    const { sample } = await fetchSample(api, data.SAMPLE_DOCUMENT.SALES_INVOICE_PENDING);
    const documentNo = data.uniqueValue("PRCk");
    const payment = await api.add(DATASOURCE.PAYMENT_IN, {
      organization: sample.organization,
      documentType: data.DOCUMENT_TYPE.AR_RECEIPT.id,
      businessPartner: sample.businessPartner,
      paymentDate: today(),
      currency: sample.currency,
      amount: 0,
      financialTransactionAmount: 0,
      financialTransactionConvertRate: 1,
      paymentMethod: data.PAYMENT_METHOD.SPAIN_1.id,
      account: data.FINANCIAL_ACCOUNT.SPAIN_BANK.id,
      receipt: true,
      status: "RPAP",
      documentNo,
    });
    try {
      await app.sidebar.navigateTo("paymentIn");
      await app.grid.filter("Document No.", documentNo);
      await app.grid.openRowForm(app.grid.rowWithCell(documentNo));
      await runAndWaitForResponse(page, DEFAULTS_URL, () => app.toolbar.process("Add Details"));

      const modal = app.processModal.root;
      const glSection = modal.getByRole("button", { name: "GL Items", exact: true });
      if ((await glSection.getAttribute("aria-expanded")) !== "true") await glSection.click();
      await modal.getByRole("button", { name: "Add row", exact: true }).click();
      const receivedIn = modal.getByRole("textbox", { name: "Received In", exact: true }).first();
      const paidOut = modal.getByRole("textbox", { name: "Paid Out", exact: true }).first();

      // As Classic (glItemAmountOnChange), the amount typed on one side zeroes the other one
      await receivedIn.fill("30");
      await page.keyboard.press("Tab");
      await paidOut.fill("20");
      await page.keyboard.press("Tab");
      await expect.poll(async () => Number(await receivedIn.inputValue())).toBe(0);
      await receivedIn.fill("30");
      await page.keyboard.press("Tab");
      await expect.poll(async () => Number(await paidOut.inputValue())).toBe(0);
      await app.processModal.close();
    } finally {
      await api.remove(DATASOURCE.PAYMENT_IN, payment.id);
    }
  });
});
