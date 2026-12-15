import { expect, test } from "../../support/fixtures";
import { FILE_DOWNLOAD_TIMEOUT } from "../../support/wait";

/** "Payables Aging Schedule" (OBUIAPP_Report process definition) in the sidebar menu. */
const AGING_SCHEDULE = {
  search: "aging",
  menuId: "B6D984F9FEFB412D827A37BACF2F1D66",
  title: "Payables Aging Schedule",
};
const OVERDUE_GROUP = "Number Of Days Overdue: Group";
/** Default value of the four aging columns (days overdue). */
const COLUMN_DEFAULTS = {
  [`${OVERDUE_GROUP} One`]: "30",
  [`${OVERDUE_GROUP} Two`]: "60",
  [`${OVERDUE_GROUP} Three`]: "90",
  [`${OVERDUE_GROUP} Four`]: "120",
};
/** Narrow enough for the names of the aging columns not to fit in the three lines a name can use. */
const NARROW_VIEWPORT = { width: 800, height: 720 };
/** Letters can stick out of their line by a pixel or two without hiding any text. */
const MIN_HIDDEN_PIXELS = 5;
const PDF_EXPORT = '[data-testid^="ReportExportButton_PDF"]';
const PDF_FILE = /\.pdf$/i;

/**
 * An OBUIAPP_Report process definition opened from the menu: its parameters get their defaults and
 * the PDF export downloads the report, leaving the modal open for another export. Read-only.
 */
test.describe("Process - OBUIAPP report launched from the menu @regression @process", () => {
  test("opens with its defaults and downloads the PDF report", async ({ app, page }) => {
    await app.sidebar.openMenuEntry(AGING_SCHEDULE.search, AGING_SCHEDULE.menuId);
    await app.processModal.expectTitle(AGING_SCHEDULE.title);
    for (const [parameter, value] of Object.entries(COLUMN_DEFAULTS)) {
      await expect(app.processModal.root.locator(`input[aria-label="${parameter}"]`)).toHaveValue(value);
    }

    const download = page.waitForEvent("download", { timeout: FILE_DOWNLOAD_TIMEOUT });
    await app.processModal.root.locator(PDF_EXPORT).click();
    expect((await download).suggestedFilename()).toMatch(PDF_FILE);
    await expect(app.processModal.title).toBeVisible();
  });

  test("shows long parameter names in full, with a tooltip when they do not fit", async ({ app, page }) => {
    await app.sidebar.openMenuEntry(AGING_SCHEDULE.search, AGING_SCHEDULE.menuId);
    const [[firstParameter, firstValue]] = Object.entries(COLUMN_DEFAULTS);
    const input = app.processModal.root.locator(`input[aria-label="${firstParameter}"]`);
    await expect(input).toHaveValue(firstValue);

    // Part of a name is hidden when its text is wider or taller than its box
    for (const parameter of Object.keys(COLUMN_DEFAULTS)) {
      const name = app.processModal.root.getByText(parameter, { exact: true });
      const hiddenPixels = await name.evaluate((element) =>
        Math.max(element.scrollWidth - element.clientWidth, element.scrollHeight - element.clientHeight)
      );
      expect(hiddenPixels, `hidden pixels of "${parameter}"`).toBeLessThan(MIN_HIDDEN_PIXELS);
    }

    await page.setViewportSize(NARROW_VIEWPORT);
    await input.focus();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toHaveText(firstParameter);

    // Escape belongs to the tooltip first: the window stays open
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await expect(app.processModal.title).toBeVisible();
  });
});
