import type { Page } from "@playwright/test";
import { expect, test } from "../../support/fixtures";
import { HEADER_FIELDS, pick } from "../../support/flows/stockDocuments";
import { LOCATOR, SAMPLE_DOCUMENT, UOM_ID } from "../../support/registry/data";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS } from "../../support/registry/windows";

const DOCUMENT_NO = "Document No.";
const LINES = "Lines";
const DELETED = /has been deleted successfully/;
const today = (): string => new Date().toISOString().slice(0, 10);

/**
 * Deleting a line of a goods shipment from its form goes back to the grid without asking the server for the deleted
 * line and without an error in the console (ETC-60): the selection used to stay on the deleted line until the success
 * message went away, so the form tried to load it ("URL navigation to invalid record"). The shipment is a draft the
 * spec creates through the datasource, with one line, and deletes at the end.
 */
test.describe("Grid - deleting a goods shipment line from its form clears what showed it @smoke @grid", () => {
  let shipmentId: string | undefined;

  test.afterEach(async ({ api }) => {
    if (shipmentId) {
      await api.remove(DATASOURCE.GOODS_SHIPMENT, shipmentId);
      shipmentId = undefined;
    }
  });

  async function createShipment(
    api: Parameters<Parameters<typeof test>[2]>[0]["api"],
    documentNo: string,
    productId: string
  ) {
    const [sample] = await api.fetch(DATASOURCE.GOODS_SHIPMENT, {
      criteria: [{ fieldName: "documentNo", operator: "equals", value: SAMPLE_DOCUMENT.GOODS_SHIPMENT_COMPLETED }],
      limit: 1,
    });
    expect(sample, "no sample goods shipment").toBeDefined();
    const header = await api.add(DATASOURCE.GOODS_SHIPMENT, {
      ...pick(sample, HEADER_FIELDS),
      documentNo,
      movementDate: today(),
      accountingDate: today(),
    });
    const line = await api.add(DATASOURCE.GOODS_SHIPMENT_LINE, {
      organization: sample.organization,
      shipmentReceipt: header.id,
      lineNo: 10,
      product: productId,
      uOM: UOM_ID.UNIT,
      movementQuantity: 1,
      storageBin: LOCATOR.L01.id,
    });
    return { header: String(header.id), line: String(line.id) };
  }

  test("the line deleted from its form is not asked for and the window goes back to the grid", async ({
    app,
    api,
    data,
    page,
  }) => {
    test.setTimeout(180_000);
    const documentNo = data.uniqueValue("GRDo");
    const product = data.PRODUCT.VOLLEY_BALL;
    const created = await createShipment(api, documentNo, product.id);
    shipmentId = created.header;

    await app.sidebar.navigateTo("goodsShipment");
    await app.toolbar.disableImplicitFilter();
    await app.grid.filter(DOCUMENT_NO, documentNo);
    await app.grid.setRowSelected(app.grid.rowWithCell(documentNo), true);
    await app.tabs.open(LINES);
    const lines = page.getByTestId(`Tab__${TABS.GOODS_SHIPMENT_LINES}`);
    await app.grid.openRowForm(app.grid.rowWithCell(product.name, lines));

    const requestsForTheLine: string[] = [];
    const logged: string[] = [];
    await app.toolbar.button("delete", "child").click();
    const confirm = page.getByRole("button", { name: "Confirm", exact: true });
    await expect(confirm).toBeVisible();
    // Only what happens from the delete on counts: opening the form already asks for the line, as it must
    watch(page, created.line, requestsForTheLine, logged);
    await confirm.click();
    await expect(page.getByText(DELETED)).toBeVisible();

    // Back in the grid of the lines, now empty, while the message is still on screen
    await expect(app.grid.rowWithCell(product.name, lines)).toBeHidden();
    await expect(page.getByText(DELETED), "the checks ran after the message was gone").toBeVisible();
    await expect(page.getByText(DELETED)).toBeHidden();
    expect(requestsForTheLine, "the deleted line was requested").toEqual([]);
    expect(logged, `the console logged the deleted record: line ${created.line}, shipment ${created.header}`).toEqual(
      []
    );
  });
});

/** Records what asks for the deleted line (the DELETE that removes it is not one) and what the console logs about it. */
function watch(page: Page, lineId: string, requests: string[], logged: string[]): void {
  page.on("request", (request) => {
    const body = request.postData() ?? "";
    if (request.method() !== "DELETE" && (request.url().includes(lineId) || body.includes(lineId))) {
      requests.push(`${request.method()} ${request.url()} ${body.slice(0, 300)}`);
    }
  });
  page.on("pageerror", (error) => logged.push(error.message));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type()) && /invalid record/.test(message.text())) {
      logged.push(message.text());
    }
  });
}
