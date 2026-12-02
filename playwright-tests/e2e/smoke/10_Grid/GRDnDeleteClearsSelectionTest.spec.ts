import type { Page } from "@playwright/test";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS } from "../../support/registry/windows";

const DOCUMENT_NO = "Document No.";
const LINES = "Lines";
const LINE_TAX = "Line Tax";
const SAVE_ORDER = /\/api\/datasource\/Order\?.*_operationType=add/;
const SAVE_LINE = /\/api\/datasource\/OrderLine\?.*_operationType=add/;
const DELETED = /has been deleted successfully/;
/** The identifier of a line in the breadcrumb ends with its number and amount: "… - 4.14 - 10 - 2.00". */
const lineInBreadcrumb = (lineNo: string) => new RegExp(` - ${lineNo} - `);
/** How long the checks wait for what the delete leaves: shorter than the success message (4 s) they are made under. */
const WHILE_MESSAGE = 2_000;
const FIRST_LINE = "10";
const SECOND_LINE = "20";

/**
 * After deleting records the window stops showing them as soon as the delete ends, as in Classic: the selection is
 * cleared, the breadcrumb and the child tabs do not show them and nothing asks the server for them (ETC-60). The
 * checks are made while the success message is still on screen: the selection used to be cleared only when it went
 * away. Each test creates its own draft order with lines and deletes it afterwards.
 */
test.describe("Grid - deleting records clears what showed them @smoke @grid", () => {
  test.describe.configure({ mode: "parallel" });

  let createdOrder: string | undefined;
  let lineIds: string[] = [];

  test.afterEach(async ({ api }) => {
    if (createdOrder) {
      await api.remove(DATASOURCE.SALES_ORDER, createdOrder);
      createdOrder = undefined;
    }
    lineIds = [];
  });

  /** A saved draft order with `count` lines of Final good A: the order selected and its Lines tab open. */
  async function openOrderWithLines(
    app: App,
    page: Page,
    data: { BUSINESS_PARTNER: { CUSTOMER_A: { id: string } }; PRODUCT: { FINAL_GOOD_A: { id: string; name: string } } },
    count: number,
    options: { stayInLastLine?: boolean } = {}
  ): Promise<void> {
    page.on("response", async (response) => {
      if (response.request().method() !== "POST" || !response.ok()) return;
      const url = response.url();
      if (!SAVE_ORDER.test(url) && !SAVE_LINE.test(url)) return;
      const id = (await response.json())?.response?.data?.[0]?.id;
      if (!id) return;
      if (SAVE_LINE.test(url)) lineIds.push(id);
      else createdOrder ??= id;
    });
    await app.sidebar.navigateTo("salesOrder");
    await app.toolbar.newRecord();
    await app.field.selectById("Business Partner", data.BUSINESS_PARTNER.CUSTOMER_A.id);
    await page.keyboard.press("Control+s");
    await app.breadcrumb.documentNumber();
    await expect(app.field.input(DOCUMENT_NO)).not.toHaveValue(/^</);
    const documentNo = await app.field.input(DOCUMENT_NO).inputValue();
    await app.toolbar.closeRecord();
    await app.toolbar.disableImplicitFilter();
    await app.grid.filter(DOCUMENT_NO, documentNo);
    await app.grid.setRowSelected(app.grid.rowWithCell(documentNo), true);
    await app.tabs.open(LINES);

    for (let line = 1; line <= count; line++) {
      await app.toolbar.newRecord("child");
      const product = data.PRODUCT.FINAL_GOOD_A;
      await app.field.pickWithKeyboard("Product", product.id, { search: product.name, callout: true, level: "child" });
      await app.toolbar.save("child");
      await app.toast.closeAll();
      if (line < count || !options.stayInLastLine) await app.toolbar.closeRecord("child");
    }
    await expect.poll(() => lineIds.length).toBe(count);
  }

  /** Confirms the delete dialog and waits for the success message, which stays 4 seconds. */
  async function confirmDelete(page: Page): Promise<void> {
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByText(DELETED)).toBeVisible();
  }

  const linesGrid = (page: Page) => page.getByTestId(`Tab__${TABS.SALES_ORDER_LINES}`);

  test("deleting the two selected lines clears the selection, the breadcrumb and the child tabs", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(240_000);
    await openOrderWithLines(app, page, data, 2);
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning" && /invalid record/.test(message.text())) warnings.push(message.text());
    });
    await expect(app.tabs.tab(LINE_TAX)).toBeVisible();
    await app.grid.setRowSelected(app.grid.rowWithCell(FIRST_LINE, linesGrid(page)), true);
    await app.grid.setRowSelected(app.grid.rowWithCell(SECOND_LINE, linesGrid(page)), true);
    await expect(app.breadcrumb.root).toContainText(lineInBreadcrumb(FIRST_LINE));

    await app.toolbar.button("delete", "child").click();
    await confirmDelete(page);

    // Under the success message: nothing selected, no deleted line in the path, the lines' child tabs closed
    await expect(app.toolbar.button("delete", "child")).toBeDisabled({ timeout: WHILE_MESSAGE });
    await expect(app.breadcrumb.root).not.toContainText(lineInBreadcrumb(FIRST_LINE), { timeout: WHILE_MESSAGE });
    await expect(app.breadcrumb.root).not.toContainText(lineInBreadcrumb(SECOND_LINE), { timeout: WHILE_MESSAGE });
    await expect(app.tabs.tab(LINE_TAX)).toBeHidden({ timeout: WHILE_MESSAGE });
    await expect(page.getByText(DELETED), "the checks ran after the message was gone").toBeVisible();
    await expect(app.grid.rowWithCell(FIRST_LINE, linesGrid(page))).toBeHidden();
    // The window did not go looking for a selected record that was no longer there
    expect(warnings, "the window navigated to a deleted record").toEqual([]);
  });

  test("deleting one of two lines leaves only the remaining line in the breadcrumb", async ({ app, data, page }) => {
    test.setTimeout(240_000);
    await openOrderWithLines(app, page, data, 2);
    // The line saved last stays selected: only the first one must be
    await app.grid.setRowSelected(app.grid.rowWithCell(SECOND_LINE, linesGrid(page)), false);
    await app.grid.setRowSelected(app.grid.rowWithCell(FIRST_LINE, linesGrid(page)), true);
    await expect(app.breadcrumb.root).toContainText(lineInBreadcrumb(FIRST_LINE));

    await app.toolbar.button("delete", "child").click();
    await confirmDelete(page);

    // As in Classic, the window shows the remaining line (selected, as the only one left) and never the deleted one
    await expect(app.breadcrumb.root).not.toContainText(lineInBreadcrumb(FIRST_LINE), { timeout: WHILE_MESSAGE });
    await expect(page.getByText(DELETED), "the checks ran after the message was gone").toBeVisible();
    // The other line is still there
    await expect(app.grid.rowWithCell(SECOND_LINE, linesGrid(page))).toBeVisible();
    await expect(app.grid.rowWithCell(FIRST_LINE, linesGrid(page))).toBeHidden();
  });

  test("deleting a line from its form goes back to the grid without asking for the deleted line", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(240_000);
    await openOrderWithLines(app, page, data, 1, { stayInLastLine: true });
    const [deletedId] = lineIds;
    const requestsForTheLine: string[] = [];
    const errors: string[] = [];
    page.on("request", (request) => {
      const body = request.postData() ?? "";
      if (request.method() !== "DELETE" && (request.url().includes(deletedId) || body.includes(deletedId))) {
        requestsForTheLine.push(`${request.method()} ${request.url()}`);
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await app.toolbar.button("delete", "child").click();
    await confirmDelete(page);

    // The grid of the lines is back, empty, and nothing asked the server for the deleted line
    await expect(app.grid.rowWithCell(FIRST_LINE, linesGrid(page))).toBeHidden();
    await expect(page.getByText(DELETED), "the checks ran after the message was gone").toBeVisible();
    await expect(page.getByText(DELETED)).toBeHidden();
    expect(requestsForTheLine, "the deleted line was requested").toEqual([]);
    expect(errors.filter((text) => /invalid record|OrderLine/i.test(text))).toEqual([]);
  });

  test("deleting the order itself clears the breadcrumb and closes the tabs of its lines", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(240_000);
    await openOrderWithLines(app, page, data, 1);
    const documentNo = await app.breadcrumb.documentNumber();
    await expect(app.breadcrumb.root).toContainText(documentNo);
    await expect(app.tabs.tab(LINES)).toBeVisible();

    await app.toolbar.button("delete").click();
    await confirmDelete(page);
    // The order and its line are gone: nothing is deleted a second time when the test ends
    createdOrder = undefined;

    // Under the success message: the deleted order is not in the path and its child tabs are closed
    await expect(app.breadcrumb.root).not.toContainText(documentNo, { timeout: WHILE_MESSAGE });
    await expect(app.tabs.tab(LINES)).toBeHidden({ timeout: WHILE_MESSAGE });
    await expect(page.getByText(DELETED), "the checks ran after the message was gone").toBeVisible();
  });
});
