/** Completed invoices a spec creates through the `api` fixture, as copies of a sample invoice of the core data. */
import { expect } from "@playwright/test";
import type { ApiData, RecordValues, SavedRecord } from "../api/ApiData";
import { DATASOURCE } from "../registry/datasources";

/** Handler of "Process Invoices" (com.smf.jobs.defaults), which completes the invoices. */
const PROCESS_INVOICES_HANDLER = "com.smf.jobs.defaults.ProcessInvoices";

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

/** Unit price of the lines: the totals stay small, so the amounts are typed and read without a grouping separator. */
const UNIT_PRICE = 10;

/** Which invoice to copy: a sales one (window Sales Invoice) or a purchase one (window Purchase Invoice). */
export type InvoiceKind = "sales" | "purchase";

const TARGETS = {
  sales: { header: DATASOURCE.SALES_INVOICE, line: DATASOURCE.SALES_INVOICE_LINE },
  purchase: { header: DATASOURCE.PURCHASE_INVOICE, line: DATASOURCE.PURCHASE_INVOICE_LINE },
} as const;

/** The sample invoice and its first line, whose fields the copies take. */
export interface InvoiceSample {
  kind: InvoiceKind;
  header: RecordValues;
  line: RecordValues;
}

/** A completed invoice of the spec: its record, number and grand total. */
export interface CompletedInvoice {
  record: SavedRecord;
  documentNo: string;
  total: number;
}

/** The first record of `target` whose `field` equals `value`. */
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

/** Today, as the datasource takes a date. */
const today = () => new Date().toISOString().slice(0, 10);

/** Reads the sample invoice `documentNo` of the sample data and its first line. */
export async function fetchInvoiceSample(api: ApiData, kind: InvoiceKind, documentNo: string): Promise<InvoiceSample> {
  const header = await fetchOne(api, TARGETS[kind].header, "documentNo", documentNo);
  const line = await fetchOne(api, TARGETS[kind].line, "invoice", String(header.id));
  return { kind, header, line };
}

/** The current values of an invoice of the spec, e.g. its pending amount once a payment ran. */
export function fetchInvoice(api: ApiData, kind: InvoiceKind, id: string): Promise<RecordValues> {
  return fetchOne(api, TARGETS[kind].header, "id", id);
}

/** Another business partner of the same kind as the sample's, with one of its addresses. */
export interface InvoicePartner {
  id: string;
  addressId: string;
}

/**
 * Creates and completes copies of the sample invoice, one per entry of `quantities` (units of its only line), for
 * `partner` when given. They are completed through the handler of Process Invoices `processInvoicesId`, the way the
 * window does.
 */
export async function createCompletedInvoices(
  api: ApiData,
  sample: InvoiceSample,
  options: { documentNos: string[]; quantities: number[]; processInvoicesId: string; partner?: InvoicePartner }
): Promise<CompletedInvoice[]> {
  const target = TARGETS[sample.kind];
  const drafts: SavedRecord[] = [];
  for (const [index, documentNo] of options.documentNos.entries()) {
    const quantity = options.quantities[index];
    const header = pick(sample.header, HEADER_FIELDS);
    if (options.partner) {
      header.businessPartner = options.partner.id;
      header.partnerAddress = options.partner.addressId;
    }
    const invoice = await api.add(target.header, {
      ...header,
      documentNo,
      invoiceDate: today(),
      accountingDate: today(),
    });
    await api.add(target.line, {
      ...pick(sample.line, LINE_FIELDS),
      invoice: invoice.id,
      lineNo: 10,
      invoicedQuantity: quantity,
      unitPrice: UNIT_PRICE,
      listPrice: UNIT_PRICE,
      standardPrice: UNIT_PRICE,
      lineNetAmount: UNIT_PRICE * quantity,
    });
    drafts.push(invoice);
  }
  await api.runProcessAction(options.processInvoicesId, PROCESS_INVOICES_HANDLER, {
    recordIds: drafts.map((invoice) => invoice.id),
    _entityName: "Invoice",
    _params: { DocAction: "CO", POReference: "", VoidDate: null, VoidAccountingDate: null },
    _buttonValue: "DONE",
  });
  const completed: CompletedInvoice[] = [];
  for (const draft of drafts) {
    const invoice = await fetchInvoice(api, sample.kind, draft.id);
    expect(invoice.documentStatus, `invoice ${draft.documentNo} was not completed`).toBe("CO");
    completed.push({ record: draft, documentNo: String(draft.documentNo), total: Number(invoice.grandTotalAmount) });
  }
  return completed;
}
