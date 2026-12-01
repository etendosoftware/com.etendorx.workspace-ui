import type { Page } from "@playwright/test";
import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { runAndWaitForFormInitialization } from "../../support/wait";

const ORDERED_QUANTITY = "Ordered Quantity";
const NET_UNIT_PRICE = "Net Unit Price";
const LINE_NET_AMOUNT = "Line Net Amount";
const DISCOUNT = "Discount";
const FIELD_TIMEOUT = 15_000;

/**
 * Types `text` in a numeric field like a user and leaves it, waiting for the callout the change sends. The callout
 * of a numeric field runs as the field is left, so it must read the number just typed (ETC-63).
 */
async function typeAndLeave(app: App, page: Page, label: string, text: string): Promise<void> {
  const input = app.field.input(label).first();
  await input.click();
  await input.press("Control+a");
  await input.pressSequentially(text);
  await runAndWaitForFormInitialization(page, () => input.press("Tab"));
}

/**
 * Changing a value of a new line recalculates the line as in Classic and as in a saved line, and a later change
 * keeps what the user typed (ETC-63). A new line is the case that failed: its form already has changes (the
 * product it was created with), and the numeric fields wrote their value only when they were left, after their
 * callout had already read the previous one.
 */
test.describe("Form - new document line recalculates on a price change @smoke @form", () => {
  test("Sales Order: the price typed in a new line recalculates it and survives a quantity change", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(180_000);
    await app.sidebar.navigateTo("salesOrder");
    await app.toolbar.newRecord();
    await app.field.selectById("Business Partner", data.BUSINESS_PARTNER.CUSTOMER_A.id);
    await app.toolbar.save();
    await app.toast.closeAll();
    await app.tabs.open("Lines");
    await app.toolbar.newRecord("child");
    const product = data.PRODUCT.FINAL_GOOD_A;
    await app.field.pickWithKeyboard("Product", product.id, { search: product.name, callout: true, level: "child" });
    await expect(app.field.container("UOM")).toContainText(/.+/, { timeout: FIELD_TIMEOUT });
    // The product brings its list price (2.00): the line is worth one unit at that price
    await expect(app.field.input(NET_UNIT_PRICE).first()).toHaveValue("2.00");
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("2.00");

    // A lower price: the line amount and the discount against the list price follow it at once
    await typeAndLeave(app, page, NET_UNIT_PRICE, "1.00");
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("1.00", { timeout: FIELD_TIMEOUT });
    await expect(app.field.input(DISCOUNT).first()).toHaveValue("50", { timeout: FIELD_TIMEOUT });

    // The quantity changes afterwards: the price typed stays, and the amount uses it (4 x 1.00)
    await typeAndLeave(app, page, ORDERED_QUANTITY, "4");
    await expect(app.field.input(NET_UNIT_PRICE).first()).toHaveValue("1.00", { timeout: FIELD_TIMEOUT });
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("4.00", { timeout: FIELD_TIMEOUT });
    await expect(app.field.input(DISCOUNT).first()).toHaveValue("50");

    // Saved with the same price, discount and amount
    await app.toolbar.save("child");
    await app.toast.closeAll();
    await expect(app.field.input(NET_UNIT_PRICE).first()).toHaveValue("1.00", { timeout: FIELD_TIMEOUT });
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("4.00");
    await expect(app.field.input(DISCOUNT).first()).toHaveValue("50");

    // A saved line keeps recalculating as before
    await typeAndLeave(app, page, NET_UNIT_PRICE, "3.00");
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("12.00", { timeout: FIELD_TIMEOUT });
  });

  test("Purchase Order: the price typed in a new line recalculates it and survives a quantity change", async ({
    app,
    data,
    page,
  }) => {
    test.setTimeout(180_000);
    await app.sidebar.navigateTo("purchaseOrder");
    await app.toolbar.newRecord();
    await app.field.selectById("Business Partner", data.BUSINESS_PARTNER.VENDOR_A.id);
    await app.toolbar.save();
    await app.toast.closeAll();
    await app.tabs.open("Lines");
    await app.toolbar.newRecord("child");
    await app.field.pickWithKeyboard("Product", data.PRODUCT.RAW_MATERIAL_A.id, {
      search: "Raw material",
      callout: true,
      level: "child",
    });
    await expect(app.field.container("UOM")).toContainText(/.+/, { timeout: FIELD_TIMEOUT });

    await typeAndLeave(app, page, NET_UNIT_PRICE, "1.00");
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("1.00", { timeout: FIELD_TIMEOUT });

    await typeAndLeave(app, page, ORDERED_QUANTITY, "4");
    await expect(app.field.input(NET_UNIT_PRICE).first()).toHaveValue("1.00", { timeout: FIELD_TIMEOUT });
    await expect(app.field.input(LINE_NET_AMOUNT).first()).toHaveValue("4.00", { timeout: FIELD_TIMEOUT });
  });
});
