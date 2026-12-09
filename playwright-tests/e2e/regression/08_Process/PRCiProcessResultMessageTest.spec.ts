import type { Page } from "@playwright/test";
import type { ApiData, RecordValues, SavedRecord } from "../../support/api/ApiData";
import { expect, test } from "../../support/fixtures";
import { overrideField } from "../../support/processOverrides";
import { DATASOURCE } from "../../support/registry/datasources";
import { WINDOW_IDS } from "../../support/registry/windows";

/** The display logic of the button without its `InvoiceProcessButton` preference, which the bare core lacks. */
const SHOWN_UNLESS_CLOSED_OR_VOIDED =
  "OB.Utilities.getValue(currentValues,'documentStatus') !== 'CL' && OB.Utilities.getValue(currentValues,'documentStatus') !== 'VO'";
/**
 * Menu entry of the button: its list value, as in Classic. With several records selected only multi-record
 * processes stay in the menu, so the classic "Complete" (DocAction) never competes with it.
 */
const COMPLETE = "Complete";
/** The execution of the Bulk Completion handler; `ProcessInvoicesDefaults` only loads the document actions. */
const isExecution = (url: string) => url.includes("ProcessInvoices") && !url.includes("ProcessInvoicesDefaults");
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
/** Line fields copied from the first line of the sample invoice: product, unit, prices and tax. */
const LINE_FIELDS = ["organization", "product", "uOM", "unitPrice", "listPrice", "standardPrice", "tax"];

let drafts: SavedRecord[] = [];

// Removed while the page is still open, also when the test failed or timed out. A completed invoice cannot
// be deleted: it stays, with its unique number, like the documents of the sales flows.
test.afterEach(async ({ api }) => {
  for (const draft of drafts) {
    await api.remove(DATASOURCE.SALES_INVOICE, draft.id);
  }
  drafts = [];
});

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

/**
 * The message of a finished process follows Classic's `handleResponse`: an answer with a `message` is shown
 * with its title and its text, one without it is not reported, and a success closes by itself. The handler is
 * the real multi-record "Process Invoices" wired to the Sales Invoice button, as in PRCh.
 */
test.describe("Process result message follows Classic @regression @process", () => {
  /** Two invoices with a line: completing them succeeds. */
  async function selectTwoCompletableInvoices({
    app,
    api,
    data,
    page,
  }: Pick<Parameters<Parameters<typeof test>[2]>[0], "app" | "api" | "data" | "page">) {
    const override = await overrideField(page, WINDOW_IDS.SALES_INVOICE, data.FIELD.SALES_INVOICE_PROCESS_INVOICES, {
      processAction: undefined,
      processDefinition: await api.processMetadata(data.PROCESS.PROCESS_INVOICES),
      displayLogicExpression: SHOWN_UNLESS_CLOSED_OR_VOIDED,
    });
    const sample = await fetchOne(
      api,
      DATASOURCE.SALES_INVOICE,
      "documentNo",
      data.SAMPLE_DOCUMENT.SALES_INVOICE_PENDING
    );
    const sampleLine = await fetchOne(api, DATASOURCE.SALES_INVOICE_LINE, "invoice", String(sample.id));
    const today = new Date().toISOString().slice(0, 10);
    const invoices: SavedRecord[] = [];
    for (const documentNo of [data.uniqueValue("PRCi"), data.uniqueValue("PRCi")]) {
      const invoice = await api.add(DATASOURCE.SALES_INVOICE, {
        ...pick(sample, HEADER_FIELDS),
        documentNo,
        invoiceDate: today,
        accountingDate: today,
      });
      drafts.push(invoice);
      await api.add(DATASOURCE.SALES_INVOICE_LINE, {
        ...pick(sampleLine, LINE_FIELDS),
        invoice: invoice.id,
        lineNo: 10,
        invoicedQuantity: 1,
        lineNetAmount: sampleLine.unitPrice,
      });
      invoices.push(invoice);
    }
    await app.sidebar.navigateTo("salesInvoice");
    expect(override.applied, "the Process Invoices field was not found in the window metadata").toBeGreaterThan(0);
    const documentNumbers = invoices.map((invoice) => String(invoice.documentNo));
    await app.grid.filter("Document No.", documentNumbers.map((documentNo) => `==${documentNo}`).join(" or "));
    for (const documentNo of documentNumbers) {
      await app.grid.setRowSelected(app.grid.rowWithCell(documentNo), true);
    }
    await app.toolbar.process(COMPLETE);
  }

  /** Answers the execution of the process with `body` instead of running it: the invoices stay drafts. */
  async function answerWith(page: Page, body: Record<string, unknown>) {
    await page.route(
      (url) => isExecution(url.toString()),
      (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
      }
    );
  }

  test("shows the title and the text of the message the server answers", async ({ app, api, data, page }) => {
    await answerWith(page, {
      responseActions: [
        { showMsgInProcessView: { msgType: "success", msgTitle: "Success", msgText: "2 registers processed" } },
      ],
      refreshParent: true,
    });
    await selectTwoCompletableInvoices({ app, api, data, page });
    await app.processModal.execute();
    await app.toast.expectSuccess("2 registers processed");
    await expect(page.getByText("Success", { exact: true }).first()).toBeVisible();
  });

  test("shows a success that comes with a title and no text", async ({ app, api, data, page }) => {
    await answerWith(page, { message: { severity: "success", title: "Success" }, refreshParent: true });
    await selectTwoCompletableInvoices({ app, api, data, page });
    await app.processModal.execute();
    // Classic prints the title of the message even when it has no text
    await expect(page.getByText("Success", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  });

  test("shows no success message when the server answers without a message", async ({ app, api, data, page }) => {
    await answerWith(page, { refreshParent: true });
    await selectTwoCompletableInvoices({ app, api, data, page });
    await app.processModal.execute();
    await app.processModal.waitForClose();
    await expect(page.getByText("Process completed successfully")).toHaveCount(0);
    await expect(page.getByText("Success", { exact: true })).toHaveCount(0);
  });

  test("closes the process window by itself after a success", async ({ app, api, data, page }) => {
    await answerWith(page, {
      responseActions: [{ showMsgInProcessView: { msgType: "success", msgTitle: "Success", msgText: "Done" } }],
      refreshParent: true,
    });
    await selectTwoCompletableInvoices({ app, api, data, page });
    await app.processModal.execute();
    await app.toast.expectSuccess("Done");
    await app.processModal.waitForClose();
  });
});
