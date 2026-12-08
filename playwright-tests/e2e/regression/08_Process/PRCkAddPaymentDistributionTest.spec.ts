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

/**
 * Add Payment of a sales invoice behaves as Classic when the Actual Payment changes: the amount is distributed over
 * the documents in the order of the grid, each one selected with what it takes, the Expected Payment follows the
 * selection and the totals leave no difference. The dialog only offers the actions of a received payment.
 *
 * The spec creates and completes two invoices of its own (through the handler of Process Invoices) and filters the
 * documents of the dialog to them, so the invoices of Customer A other specs create or pay never take part.
 */
test.describe("Add Payment - distribution of the actual payment @regression @process", () => {
  test("selects the invoices the actual payment covers and follows them in the totals", async ({
    app,
    api,
    data,
    page,
  }) => {
    const sample = await fetchOne(
      api,
      DATASOURCE.SALES_INVOICE,
      "documentNo",
      data.SAMPLE_DOCUMENT.SALES_INVOICE_PENDING
    );
    const sampleLine = await fetchOne(api, DATASOURCE.SALES_INVOICE_LINE, "invoice", String(sample.id));
    const today = new Date().toISOString().slice(0, 10);
    const addInvoice = async (quantity: number): Promise<SavedRecord> => {
      const invoice = await api.add(DATASOURCE.SALES_INVOICE, {
        ...pick(sample, HEADER_FIELDS),
        documentNo: data.uniqueValue("PRCk"),
        invoiceDate: today,
        accountingDate: today,
      });
      await api.add(DATASOURCE.SALES_INVOICE_LINE, {
        ...pick(sampleLine, LINE_FIELDS),
        invoice: invoice.id,
        lineNo: 10,
        invoicedQuantity: quantity,
        unitPrice: UNIT_PRICE,
        listPrice: UNIT_PRICE,
        standardPrice: UNIT_PRICE,
        lineNetAmount: UNIT_PRICE * quantity,
      });
      return invoice;
    };
    const first = await addInvoice(1);
    const second = await addInvoice(2);
    // Not reached by the amount: the distribution deselects it right after selecting the second one
    const third = await addInvoice(3);
    await api.runProcessAction(data.PROCESS.PROCESS_INVOICES, PROCESS_INVOICES_HANDLER, {
      recordIds: [first.id, second.id, third.id],
      _entityName: "Invoice",
      _params: { DocAction: "CO", POReference: "", VoidDate: null, VoidAccountingDate: null },
      _buttonValue: "DONE",
    });
    const totalOf = async (invoice: SavedRecord) => {
      const completed = await fetchOne(api, DATASOURCE.SALES_INVOICE, "id", invoice.id);
      expect(completed.documentStatus, `invoice ${invoice.documentNo} was not completed`).toBe("CO");
      return Number(completed.grandTotalAmount);
    };
    const firstTotal = await totalOf(first);
    const secondTotal = await totalOf(second);
    await totalOf(third);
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
});
