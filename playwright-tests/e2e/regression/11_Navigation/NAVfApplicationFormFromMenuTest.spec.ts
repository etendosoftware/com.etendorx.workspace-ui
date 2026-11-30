import { LegacyFrame } from "../../support/components/LegacyFrame";
import { expect, test } from "../../support/fixtures";

/** "Create Shipments from Orders": a core Application Form (`AD_FORM`) in the sidebar menu. */
const SHIPMENTS_FROM_ORDERS = {
  search: "Create Shipments from Orders",
  menuId: "346",
};
/** A filter of the form page: it is on screen once the form, and not only its frame, has loaded. */
const FORM_DATE_FROM = "#paramDateFrom";
/** The Classic application, in kiosk mode, that hosts the form as a Classic tab. */
const CLASSIC_KIOSK_URL = /[?&]kiosk=true/;
/** Loading the Classic application takes longer than a bare Classic page. */
const CLASSIC_APP_TIMEOUT = 60_000;

/**
 * Application Forms open in a popup with the Classic application in kiosk mode and the form as a
 * Classic tab, as the Classic menu opens them (ETC-53). Forms with SmartClient components read the
 * labels and the layout of that application (`getFrame('LayoutMDI')`); they fail to load when the
 * form page is not inside it. Read-only: the form is only opened.
 */
test.describe("Navigation - application form opened from the menu @regression @nav", () => {
  test("opens the form as a Classic tab of the Classic application", async ({ app, page }) => {
    const popupOpened = page.context().waitForEvent("page");
    await app.sidebar.openMenuEntry(SHIPMENTS_FROM_ORDERS.search, SHIPMENTS_FROM_ORDERS.menuId);
    const popup = await popupOpened;

    await expect(popup).toHaveURL(CLASSIC_KIOSK_URL, { timeout: CLASSIC_APP_TIMEOUT });
    const form = await new LegacyFrame(popup).findFrameWith(FORM_DATE_FROM, CLASSIC_APP_TIMEOUT);
    const insideClassicApp = await form.evaluate(() => {
      const classicGetFrame = (window as unknown as { getFrame: (name: string) => unknown }).getFrame;
      return classicGetFrame("LayoutMDI") !== null;
    });
    expect(insideClassicApp, "the form is not inside the Classic application").toBe(true);

    await popup.close();
  });
});
