import type { Locator, Page } from "@playwright/test";
import type { ApiData, RecordValues } from "../../support/api/ApiData";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { GOODS_RECEIPT, GOODS_SHIPMENT, createCompletedStockDocument } from "../../support/flows/stockDocuments";
import { DATASOURCE, type DatasourceTarget } from "../../support/registry/datasources";
import type { WindowKey } from "../../support/registry/windows";

const PICK_EDIT_LINES = "Pick/Edit Lines";
const DOCUMENT_NO = "Document No.";
const BOOK = "Book";
const PROCESS_ORDER = "Process Order";
const SHIPMENT_NUMBER = "Shipment Number";
const RM_ORDER_NO = "RM Order No";
const RETURNED = "Returned";
const RETURN_REASON = "Return Reason";
const STORAGE_BIN = "Storage Bin";
const NEW_STORAGE_BIN = "New Storage Bin";
/** Units received for a return: one goes back, so the line keeps some stock and quantity of its own. */
const RECEIVED_QUANTITY = 2;
const RETURNED_QUANTITY = "1";
/** Sample reservation (Distribution good A, completed): Goods Movement only reads it. */
const SAMPLE_RESERVATION = "Distribution good A";

/** A row of the Pick/Edit grid of the process modal, by the exact text of one of its cells. */
const pickRow = (app: App, cellText: string): Locator => app.grid.rowWithCell(cellText, app.processModal.root);

/** Numeric cell editor of a selected row, by its column label. */
const numericCell = (row: Locator, label: string): Locator => row.locator(`input[aria-label="${label}"]`);

/** Text of the options a selector cell of a selected row offers. */
async function selectorOptions(page: Page, row: Locator, label: string): Promise<string[]> {
  const selector = row.getByRole("combobox", { name: label, exact: true });
  await selector.click();
  const options = page.getByRole("option");
  await expect(options.nth(1)).toBeVisible();
  const texts = await options.allInnerTexts();
  await selector.click();
  return texts.map((text) => text.trim()).filter(Boolean);
}

/**
 * Deselecting a row discards its edits, as Classic `discardEdits`: twice, so a first edit never becomes the value
 * the row gets back. Leaves the row selected with the delivered value.
 */
async function expectDeselectDiscardsEdits(app: App, row: Locator, label: string, edited: string): Promise<void> {
  const delivered = await numericCell(row, label).inputValue();
  for (const round of [1, 2]) {
    await numericCell(row, label).fill(edited);
    await app.grid.setRowSelected(row, false);
    await app.grid.setRowSelected(row, true);
    await expect(numericCell(row, label), `deselect ${round} keeps the edited ${label}`).toHaveValue(delivered);
  }
}

/** Creates the header of a return document for `partnerId` and returns its document number. */
async function createReturnHeader(app: App, window: WindowKey, partnerId: string): Promise<string> {
  await app.sidebar.navigateTo(window);
  await app.toolbar.newRecord();
  await app.field.selectById("Business Partner", partnerId);
  await app.toolbar.save();
  await app.toast.closeAll();
  // The whole number ("RFC/5"): the breadcrumb only gives its digits, and the grids filter by the whole number
  await expect(app.field.input(DOCUMENT_NO)).not.toHaveValue("");
  return app.field.input(DOCUMENT_NO).inputValue();
}

/** Opens Pick/Edit Lines and selects the row of the document `documentNo`, filtered by `column`. */
async function pickLine(app: App, column: string, documentNo: string): Promise<Locator> {
  await app.toolbar.process(PICK_EDIT_LINES);
  await app.grid.filter(column, documentNo, app.processModal.root);
  const row = pickRow(app, documentNo);
  await app.grid.setRowSelected(row, true);
  return row;
}

/** Executes the Pick/Edit Lines process and waits for the modal to close. */
async function executePickEdit(app: App): Promise<void> {
  await app.processModal.execute();
  await app.processModal.waitForClose();
  await app.toast.closeAll();
}

/** Books the return order on screen (Classic DocAction popup). */
async function book(app: App): Promise<void> {
  await app.toolbar.process(BOOK);
  await expect(app.processModal.legacyTitle).toHaveText(PROCESS_ORDER, { timeout: 10_000 });
  await app.processModal.confirm();
  await app.processModal.expectSuccess();
  await app.processModal.finishLegacy();
  await app.toast.closeAll();
}

/** A document and the lines a Pick/Edit process creates in it: where to read them. */
interface ReturnDocument {
  header: DatasourceTarget;
  line: DatasourceTarget;
  /** Property of the line that points to its header. */
  parent: string;
}

const CUSTOMER_RETURN: ReturnDocument = {
  header: DATASOURCE.RETURN_FROM_CUSTOMER,
  line: DATASOURCE.RETURN_FROM_CUSTOMER_LINE,
  parent: "salesOrder",
};
const RETURN_RECEIPT: ReturnDocument = {
  header: DATASOURCE.RETURN_MATERIAL_RECEIPT,
  line: DATASOURCE.RETURN_MATERIAL_RECEIPT_LINE,
  parent: "shipmentReceipt",
};
const VENDOR_RETURN_SHIPMENT: ReturnDocument = {
  header: DATASOURCE.RETURN_TO_VENDOR_SHIPMENT,
  line: DATASOURCE.RETURN_TO_VENDOR_SHIPMENT_LINE,
  parent: "shipmentReceipt",
};

/** The lines of the document `documentNo`, read through the datasource. */
async function linesOf(api: ApiData, document: ReturnDocument, documentNo: string): Promise<RecordValues[]> {
  const [header] = await api.fetch(document.header, {
    criteria: [{ fieldName: "documentNo", operator: "equals", value: documentNo }],
    limit: 1,
  });
  expect(header, `no ${document.header.entity} ${documentNo}`).toBeDefined();
  return api.fetch(document.line, {
    criteria: [{ fieldName: document.parent, operator: "equals", value: String(header.id) }],
  });
}

/**
 * Pick/Edit grids of the return documents, as Classic (the bare core has no UOM management, so the Returned UOM
 * column is hidden): selector cells show the value of the row and offer their
 * options (filtered by the context of the row and its header), and selecting a row fills in the values Classic's
 * selection functions fill in, so the return can be executed without typing them. Each test receives (and ships)
 * its own units of a returnable product; Goods Movement only reads a sample reservation.
 */
test.describe("Pick/Edit grids of returns and reservations @regression @process", () => {
  test("receives a customer return in the return bin filled in on selection", async ({ app, api, data, page }) => {
    const product = data.PRODUCT.VOLLEY_BALL;
    const movement = { product, quantity: RECEIVED_QUANTITY, bin: data.LOCATOR.L01 };
    await createCompletedStockDocument(app, api, GOODS_RECEIPT, movement);
    const shipmentNo = await createCompletedStockDocument(app, api, GOODS_SHIPMENT, { ...movement, quantity: 1 });

    // Return from Customer: the selector of the selected shipment line shows its value and offers the reasons
    const returnNo = await createReturnHeader(app, "returnFromCustomer", data.BUSINESS_PARTNER.CUSTOMER_A.id);
    const shipmentLine = await pickLine(app, SHIPMENT_NUMBER, shipmentNo);
    await expectDeselectDiscardsEdits(app, shipmentLine, RETURNED, RETURNED_QUANTITY);
    const reasonCell = shipmentLine.getByRole("combobox", { name: RETURN_REASON, exact: true });
    await expect(reasonCell, "the cell shows the label of its field").not.toContainText(RETURN_REASON);
    const reasons = await selectorOptions(page, shipmentLine, RETURN_REASON);
    expect(reasons.length, "Return Reason offers no reasons").toBeGreaterThan(1);
    const reason = reasons[1];
    await numericCell(shipmentLine, RETURNED).fill(RETURNED_QUANTITY);
    await reasonCell.click();
    await page.getByRole("option", { name: reason, exact: true }).click();
    await executePickEdit(app);
    const [returnLine] = await linesOf(api, CUSTOMER_RETURN, returnNo);
    expect(returnLine?.returnReason$_identifier, "the return line does not keep the chosen reason").toBe(reason);
    await book(app);

    // Return Material Receipt: selecting the line fills in the pending quantity and the return bin
    const receiptNo = await createReturnHeader(app, "returnMaterialReceipt", data.BUSINESS_PARTNER.CUSTOMER_A.id);
    const returnLineRow = await pickLine(app, RM_ORDER_NO, returnNo);
    await expect(numericCell(returnLineRow, "Receiving")).toHaveValue(RETURNED_QUANTITY);
    const bin = returnLineRow.getByRole("combobox", { name: STORAGE_BIN, exact: true });
    await expect(bin).toHaveText(data.LOCATOR.RETURN_BIN.value);
    const bins = await selectorOptions(page, returnLineRow, STORAGE_BIN);
    // The bins of the warehouse of the receipt (the selector filters them by it), not only the bin of the row
    expect(bins, "Storage Bin offers no other bin of the warehouse").toContain(data.LOCATOR.RETURN_BIN.value);
    expect(bins.length, "Storage Bin offers no other bin of the warehouse").toBeGreaterThan(1);
    await executePickEdit(app);
    const [receiptLine] = await linesOf(api, RETURN_RECEIPT, receiptNo);
    expect(receiptLine?.storageBin$_identifier).toBe(data.LOCATOR.RETURN_BIN.value);
  });

  test("ships a vendor return with the quantity filled in on selection", async ({ app, api, data }) => {
    const product = data.PRODUCT.VOLLEY_BALL;
    const receiptNo = await createCompletedStockDocument(app, api, GOODS_RECEIPT, {
      product,
      quantity: RECEIVED_QUANTITY,
      bin: data.LOCATOR.L01,
    });

    // Return to Vendor: the receipt line of the vendor, returned with a reason
    const returnNo = await createReturnHeader(app, "returnToVendor", data.BUSINESS_PARTNER.VENDOR_SPORTS.id);
    const receiptLine = await pickLine(app, SHIPMENT_NUMBER, receiptNo);
    await numericCell(receiptLine, RETURNED).fill(RETURNED_QUANTITY);
    await executePickEdit(app);
    await book(app);

    // Return to Vendor Shipment: selecting the line fills in Ship Qty with the pending quantity
    const shipmentNo = await createReturnHeader(app, "returnToVendorShipment", data.BUSINESS_PARTNER.VENDOR_SPORTS.id);
    const returnLineRow = await pickLine(app, RM_ORDER_NO, returnNo);
    await expect(numericCell(returnLineRow, "Ship Qty")).toHaveValue(RETURNED_QUANTITY);
    await executePickEdit(app);
    const [shipmentLine] = await linesOf(api, VENDOR_RETURN_SHIPMENT, shipmentNo);
    expect(Math.abs(Number(shipmentLine?.movementQuantity))).toBe(Number(RETURNED_QUANTITY));
  });

  test("shows an empty New Storage Bin cell of Goods Movement empty", async ({ app }) => {
    await app.sidebar.navigateTo("stockReservation");
    await app.grid.openForm(SAMPLE_RESERVATION);
    await app.toolbar.process("Goods Movement");
    const row = app.processModal.root.locator("tbody tr").first();
    await app.grid.setRowSelected(row, true);
    const newBin = row.getByRole("combobox", { name: NEW_STORAGE_BIN, exact: true });
    await expect(newBin).toBeVisible();
    await expect(newBin, "the cell shows the label of its field").not.toContainText(NEW_STORAGE_BIN);
    await app.processModal.close();
  });
});
