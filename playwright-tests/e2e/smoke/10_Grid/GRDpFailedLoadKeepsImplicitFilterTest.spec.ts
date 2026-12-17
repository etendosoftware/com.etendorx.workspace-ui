import { expect, test } from "../../support/fixtures";
import { answerWithStatus, GRID_DATA } from "../../support/network";
import { TABS } from "../../support/registry/windows";
import { runAndCaptureGridFetch } from "../../support/wait";

const SERVER_ERROR = 500;
/** Purchase Order is a transactional window: the message names its default filter. */
const IMPLICIT_FILTER_TEXT = "This grid is filtered using a transactional filter";

/**
 * A failed load shows its error and leaves the implicit filter as it was, as in Classic (ETC-98): the filter used to
 * turn itself off, so the next refresh listed every record. The failure is simulated on the grid request; no data is
 * created, and the checks do not depend on the orders of the database.
 */
test.describe("Grid - a failed load keeps the implicit filter @smoke @grid", () => {
  test("shows the error and, on the next refresh, the filtered list again", async ({ app, page }) => {
    const message = app.grid.filterMessage;
    await app.sidebar.navigateTo("purchaseOrder");
    await expect(message).toContainText(IMPLICIT_FILTER_TEXT);

    const failure = await answerWithStatus(page, GRID_DATA, SERVER_ERROR);
    await app.toolbar.button("refresh").click();

    await app.grid.expectLoadError();
    expect(failure.sent).toBe(true);
    expect(await app.toolbar.isImplicitFilterOn(), "the failed load turned the filter off").toBe(true);

    await page.unroute(GRID_DATA);
    const retry = await runAndCaptureGridFetch(page, TABS.PURCHASE_ORDER_HEADER, () =>
      app.toolbar.button("refresh").click()
    );

    expect(retry.isImplicitFilterApplied).toBe("true");
    await expect(message).toContainText(IMPLICIT_FILTER_TEXT);
    expect(await app.toolbar.isImplicitFilterOn()).toBe(true);
  });
});
