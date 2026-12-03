import { expect, test } from "../../support/fixtures";

/**
 * The status bar shows each value as the form does and as Classic does (ETC-64): a percentage field
 * (`OBAddPercentageSign`: Delivery Status, Invoice Status) keeps its sign, a list field shows its name and an
 * amount keeps its format. The order is a new draft of the spec; nothing else is changed.
 */
test.describe("Form - status bar formats its values @smoke @form", () => {
  test("shows the percentage sign of the sales order status fields and the amount format", async ({
    app,
    data,
    page,
  }) => {
    await app.sidebar.navigateTo("salesOrder");
    await app.toolbar.newRecord();
    await app.field.selectById("Business Partner", data.BUSINESS_PARTNER.CUSTOMER_A.id);
    await app.toolbar.save();
    await app.toast.closeAll();

    const statusBar = page.getByTestId("status-bar-container").filter({ visible: true });
    await expect(statusBar).toBeVisible();
    // Percentages: Classic shows "0 %", not a bare "0"
    await expect(statusBar).toContainText(/Delivery Status:\s*0 %/);
    await expect(statusBar).toContainText(/Invoice Status:\s*0 %/);
    // A list field shows its name, not its code
    await expect(statusBar).toContainText("Draft");
    await expect(statusBar).not.toContainText(/Document Status:\s*DR\b/);
    // An amount keeps the form format (two decimals)
    await expect(statusBar).toContainText(/Total Gross Amount:\s*0\.00/);
  });
});
