import type { Page } from "@playwright/test";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS } from "../../support/registry/windows";
import { runAndWaitForFormInitialization, runAndWaitForResponse } from "../../support/wait";

const ORDERED_QUANTITY = "Ordered Quantity";
const LINES = "Lines";
const FIELD_TIMEOUT = 15_000;
const TOTAL_TIMEOUT = 20_000;
const SAVE_REQUEST = /\/api\/datasource\/.*_operationType=(add|update)/;
const DELETE_REQUEST = /\/api\/datasource\/.*_operationType=remove/;
/** The product of the line sells at 2.00 and its tax is 3.5% on this data: a quantity of N makes 2N net and 2.07N gross. */
const UNIT_PRICE = 2;
const TAX_RATE = 0.035;

interface Totals {
  net: string;
  gross: string;
}

const totalsOf = (quantity: number): Totals => {
  const net = quantity * UNIT_PRICE;
  return { net: net.toFixed(2), gross: (net * (1 + TAX_RATE)).toFixed(2) };
};

const escape = (amount: string): string => amount.replace(".", "\\.");

/**
 * Types `quantity` in the Ordered Quantity of the line open in form view and leaves the field, waiting for the
 * callout that recalculates the line, so that the save that follows takes the new amount.
 */
async function typeQuantity(app: App, page: Page, quantity: number): Promise<void> {
  const input = app.field.input(ORDERED_QUANTITY, { level: "child" });
  await input.click();
  await input.press("Control+a");
  await input.pressSequentially(String(quantity));
  await runAndWaitForFormInitialization(page, () => input.press("Tab"));
}

/**
 * The header shows the totals of its lines without pressing Refresh (ETC-109). Read from the status bar of the
 * header: the one of the child tab is below it and shows the values of the line.
 */
async function expectHeaderTotals(page: Page, quantity: number): Promise<void> {
  const { net, gross } = totalsOf(quantity);
  const header = page.getByTestId("status-bar-container").filter({ visible: true }).first();
  await expect(header).toContainText(new RegExp(`Total Gross Amount:\\s*${escape(gross)}`), {
    timeout: TOTAL_TIMEOUT,
  });
  await expect(header).toContainText(new RegExp(`Total Net Amount:\\s*${escape(net)}`));
}

/**
 * In Classic the parent record is refreshed every time a child record is created, edited or deleted, whatever the way
 * the user saves it. In the new UI the header kept its old totals when the line was saved with Ctrl+S, with New or
 * with the close button, and showed them right only after Refresh (ETC-109). The Sales Order is a draft the spec
 * creates and deletes.
 */
test.describe("Form - the header totals follow every save of a line @smoke @form", () => {
  let savedOrderId: string | undefined;

  test.beforeEach(({ page }) => {
    page.on("response", async (response) => {
      if (savedOrderId || !SAVE_REQUEST.test(response.url()) || response.request().method() !== "POST") return;
      if (!response.ok()) return;
      const body = await response.json();
      const record = body?.response?.data?.[0];
      // The first record saved is the order; the lines are saved later
      if (record?.documentNo) savedOrderId = record.id;
    });
  });

  // Removed while the page is still open, also when the test failed or timed out
  test.afterEach(async ({ api }) => {
    if (savedOrderId) {
      await api.remove(DATASOURCE.SALES_ORDER, savedOrderId);
      savedOrderId = undefined;
    }
  });

  test("Sales Order: the totals change after creating, editing and deleting a line, whatever the way of saving", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(300_000);
    const product = data.PRODUCT.FINAL_GOOD_A;
    const lines = page.getByTestId(`Tab__${TABS.SALES_ORDER_LINES}`);

    await app.sidebar.navigateTo("salesOrder");
    await app.toolbar.newRecord();
    await app.field.selectById("Business Partner", data.BUSINESS_PARTNER.CUSTOMER_A.id);
    await app.toolbar.save();
    await app.toast.closeAll();
    await expectHeaderTotals(page, 0);

    // Creating a line, with the Save button
    await app.tabs.open(LINES);
    await app.toolbar.newRecord("child");
    await app.field.pickWithKeyboard("Product", product.id, { search: product.name, callout: true, level: "child" });
    await expect(app.field.container("UOM")).toContainText(/.+/, { timeout: FIELD_TIMEOUT });
    await typeQuantity(app, page, 10);
    await app.toolbar.save("child");
    await app.toast.closeAll();
    await expectHeaderTotals(page, 10);

    // Editing it, with Ctrl+S
    await typeQuantity(app, page, 20);
    await runAndWaitForResponse(page, SAVE_REQUEST, () => page.keyboard.press("Control+s"));
    await expectHeaderTotals(page, 20);

    // Editing it, and then New: with the default Autosave the line is saved on its own before the new one opens
    await typeQuantity(app, page, 30);
    await runAndWaitForResponse(page, SAVE_REQUEST, () => app.toolbar.inTab(TABS.SALES_ORDER_LINES).newRecordInForm());
    await expectHeaderTotals(page, 30);
    // The new line is left empty: close it without saving anything
    await app.toolbar.closeRecord("child");

    // Editing it, and then the close button: the line is saved on its own and the grid comes back
    await app.grid.openRowForm(app.grid.rowWithCell(product.name, lines));
    await typeQuantity(app, page, 40);
    await runAndWaitForResponse(page, SAVE_REQUEST, () => app.toolbar.closeRecord("child"));
    await expectHeaderTotals(page, 40);

    // Editing it in the grid
    const row = await app.grid.editRow(app.grid.rowWithCell(product.name, lines));
    const quantity = app.grid.cellEditor(row, "orderedQuantity");
    await quantity.fill("50");
    await app.grid.saveRow(row);
    await expectHeaderTotals(page, 50);

    // Deleting it, from the grid
    await app.grid.setRowSelected(app.grid.rowWithCell(product.name, lines), true);
    await runAndWaitForResponse(page, DELETE_REQUEST, async () => {
      await app.toolbar.button("delete", "child").click();
      await page.getByRole("button", { name: "Confirm", exact: true }).click();
    });
    await expectHeaderTotals(page, 0);
  });
});
