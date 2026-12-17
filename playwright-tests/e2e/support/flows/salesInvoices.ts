/** What the specs of the multi-record "Process Invoices" share: its button in Sales Invoice and the invoices it runs on. */
import { expect, type Page } from "@playwright/test";
import type { ApiData, RecordValues } from "../api/ApiData";
import { overrideField, type AppliedOverride } from "../processOverrides";
import { DATASOURCE, type DatasourceTarget } from "../registry/datasources";
import { FIELD, PROCESS, SAMPLE_DOCUMENT } from "../registry/data";
import { WINDOW_IDS } from "../registry/windows";
import { pick } from "./stockDocuments";

/** The display logic of the button without its `InvoiceProcessButton` preference, which the bare core lacks. */
const SHOWN_UNLESS_CLOSED_OR_VOIDED =
  "OB.Utilities.getValue(currentValues,'documentStatus') !== 'CL' && OB.Utilities.getValue(currentValues,'documentStatus') !== 'VO'";
/** The execution of the "Process Invoices" handler; `ProcessInvoicesDefaults` only loads the document actions. */
export const PROCESS_INVOICES_EXECUTION = /ProcessInvoices(?!Defaults)/;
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

/**
 * Wires the "Process Invoices" button of the Sales Invoice header to the multi-record process of
 * com.smf.jobs.defaults, which the core attaches to no window. `processAction: undefined` drops the classic
 * process from the served JSON: the button runs the definition.
 */
export async function wireProcessInvoicesButton(page: Page, api: ApiData): Promise<AppliedOverride> {
  return overrideField(page, WINDOW_IDS.SALES_INVOICE, FIELD.SALES_INVOICE_PROCESS_INVOICES, {
    processAction: undefined,
    processDefinition: await api.processMetadata(PROCESS.PROCESS_INVOICES),
    displayLogicExpression: SHOWN_UNLESS_CLOSED_OR_VOIDED,
  });
}

/** The first record whose `field` equals `value`. */
export async function fetchOne(
  api: ApiData,
  target: DatasourceTarget,
  field: string,
  value: string
): Promise<RecordValues> {
  const [record] = await api.fetch(target, { criteria: [{ fieldName: field, operator: "equals", value }], limit: 1 });
  expect(record, `no ${target.entity} with ${field} = ${value}`).toBeDefined();
  return record;
}

/** The sample invoice whose header and line the specs copy; none of them processes it. */
export const fetchSampleInvoice = (api: ApiData): Promise<RecordValues> =>
  fetchOne(api, DATASOURCE.SALES_INVOICE, "documentNo", SAMPLE_DOCUMENT.SALES_INVOICE_PENDING);

/** Header of a draft invoice dated today, copied from `sample`. */
export function draftInvoiceFrom(sample: RecordValues, documentNo: string): RecordValues {
  const today = new Date().toISOString().slice(0, 10);
  return { ...pick(sample, HEADER_FIELDS), documentNo, invoiceDate: today, accountingDate: today };
}
