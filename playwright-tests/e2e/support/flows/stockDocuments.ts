/** Goods receipts and shipments the return specs create for themselves: a copy of a sample header and one line. */
import { expect } from "@playwright/test";
import type { ApiData, RecordValues } from "../api/ApiData";
import type { App } from "../components";
import { DATASOURCE, type DatasourceTarget } from "../registry/datasources";
import { SAMPLE_DOCUMENT, UOM_ID, uniqueValue, type SampleRecord, type StorageBin } from "../registry/data";
import type { WindowKey } from "../registry/windows";

/** Menu entry of the document action of goods receipts and shipments (Classic DocAction popup). */
const COMPLETE = "Complete";
/** Title of the DocAction popup of goods receipts and shipments. */
const PROCESS_SHIPMENT = "Process Shipment Java";
const LINE_NO = 10;
const DOCUMENT_NO_COLUMN = "Document No.";
/** Header fields copied from the sample document: type, partner, warehouse and delivery terms. */
export const HEADER_FIELDS = [
  "organization",
  "documentType",
  "movementType",
  "salesTransaction",
  "businessPartner",
  "partnerAddress",
  "warehouse",
  "deliveryTerms",
  "freightCostRule",
  "deliveryMethod",
  "priority",
];

/** A goods receipt or shipment: the sample it copies and where it is written and completed. */
interface StockDocumentKind {
  sampleDocumentNo: string;
  header: DatasourceTarget;
  line: DatasourceTarget;
  window: WindowKey;
}

export const GOODS_RECEIPT: StockDocumentKind = {
  sampleDocumentNo: SAMPLE_DOCUMENT.GOODS_RECEIPT_COMPLETED,
  header: DATASOURCE.GOODS_RECEIPT,
  line: DATASOURCE.GOODS_RECEIPT_LINE,
  window: "goodsReceipt",
};

export const GOODS_SHIPMENT: StockDocumentKind = {
  sampleDocumentNo: SAMPLE_DOCUMENT.GOODS_SHIPMENT_COMPLETED,
  header: DATASOURCE.GOODS_SHIPMENT,
  line: DATASOURCE.GOODS_SHIPMENT_LINE,
  window: "goodsShipment",
};

/** What a created document moves: `quantity` units (unit of measure "Unit") of `product` in `bin`. */
export interface StockMovement {
  product: SampleRecord;
  quantity: number;
  bin: StorageBin;
}

/** Today in the format the datasource reads dates (`yyyy-mm-dd`). */
const today = (): string => new Date().toISOString().slice(0, 10);

export const pick = (record: RecordValues, fields: string[]): RecordValues =>
  Object.fromEntries(fields.map((field) => [field, record[field]]));

/**
 * Creates a completed goods receipt or shipment dated today, with the header of the sample document and one line,
 * and returns its document number. The header and the line are written through the datasource (data the spec does
 * not test); the document is completed in the UI, with the Classic DocAction popup, as a user does.
 */
export async function createCompletedStockDocument(
  app: App,
  api: ApiData,
  kind: StockDocumentKind,
  movement: StockMovement
): Promise<string> {
  const [sample] = await api.fetch(kind.header, {
    criteria: [{ fieldName: "documentNo", operator: "equals", value: kind.sampleDocumentNo }],
    limit: 1,
  });
  expect(sample, `no sample document ${kind.sampleDocumentNo}`).toBeDefined();
  const documentNo = uniqueValue("PRCi");
  const header = await api.add(kind.header, {
    ...pick(sample, HEADER_FIELDS),
    documentNo,
    movementDate: today(),
    accountingDate: today(),
  });
  await api.add(kind.line, {
    organization: sample.organization,
    shipmentReceipt: header.id,
    lineNo: LINE_NO,
    product: movement.product.id,
    uOM: UOM_ID.UNIT,
    movementQuantity: movement.quantity,
    storageBin: movement.bin.id,
  });

  await app.sidebar.navigateTo(kind.window);
  await app.grid.filter(DOCUMENT_NO_COLUMN, documentNo);
  await app.grid.openForm(documentNo);
  await app.toolbar.process(COMPLETE);
  await expect(app.processModal.legacyTitle).toHaveText(PROCESS_SHIPMENT, { timeout: 10_000 });
  await app.processModal.confirm();
  await app.processModal.expectSuccess();
  await app.processModal.closeResult();
  await app.toast.closeAll();
  return documentNo;
}
