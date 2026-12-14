import type { App } from "../../support/components";
import { expect, test } from "../../support/fixtures";
import { blockRequests } from "../../support/network";
import {
  addModuleScripts,
  overrideProcessDefinition,
  type ProcessDefinitionOverrides,
} from "../../support/processOverrides";
import { PROCESS } from "../../support/registry/data";
import { WINDOW_IDS } from "../../support/registry/windows";

/** Menu entry (the button list value) and modal title (the button field) of "Open Close Periods". */
const CLOSE_PERIOD_BUTTON = "Close Period";
const OPEN_CLOSE_PERIODS = "Open Close";
const NOT_MIGRATED = "has not been migrated yet";
const RAN = "E2E manual process ran for";
/** Name of the handler the process definition gets: the function a module script defines, as in Classic. */
const HANDLER = "OB.E2E.manualHandler";
/**
 * A module script with the handler of a manual process, written as a Classic one (`handler(params, view)`): reads the
 * selection from the launching view and answers with a message in its window.
 */
const HANDLER_SCRIPT = `
OB.E2E = OB.E2E || {};
${HANDLER} = function (params) {
  const contextView = params.button.contextView;
  const record = contextView.viewGrid.getSelectedRecords()[0];
  contextView.messageBar.setMessage(
    "success",
    "E2E",
    "${RAN} " + record._identifier + " (OB.I18N " + typeof OB.I18N.getLabel + ")"
  );
};`;
const SUCCESS_TOAST = '[data-sonner-toast][data-type="success"]';
/** The Java handler the Classic script calls: never reached, the spec checks only the client side. */
const OPEN_CLOSE_HANDLER = /OpenClosePeriodHandler/;
/** A handler no module file defines (core delivers the real one, OB.OpenClose.openClose). */
const NO_HANDLER: ProcessDefinitionOverrides = { javaClassName: "OB.E2E.notDefinedByAnyModule" };

/**
 * Opens "Open Close Periods" for a sample period of Open/Close Period Control, with its
 * definition changed by `overrides`. Returns whether the handler was called, which must never happen.
 */
async function openProcessFor(app: App, period: string, overrides: ProcessDefinitionOverrides) {
  const handler = await blockRequests(app.page, OPEN_CLOSE_HANDLER);
  const override = await overrideProcessDefinition(
    app.page,
    WINDOW_IDS.PERIOD_CONTROL,
    PROCESS.OPEN_CLOSE_PERIODS,
    overrides
  );
  await app.sidebar.navigateTo("periodControl");
  await app.grid.filter("Name", period);
  await app.grid.setRowSelected(app.grid.rowWithCell(period), true);
  await app.toolbar.process(CLOSE_PERIOD_BUTTON);
  expect(override.applied, "the process definition was not found in the window metadata").toBeGreaterThan(0);
  return handler;
}

/**
 * Manual process definitions (UI pattern "Manual"): their Classic handler is client-side JS. The new UI runs the
 * function a module file defines under the Classic handler name, without a dialog as Classic, and says so when there
 * is none. The second test delivers a handler in a module script.
 * Each test gets its own browser context, so the metadata is fetched (and overridden) again.
 */
test.describe("Process - manual process definition @regression @process", () => {
  test.beforeEach(async ({ page }) => {
    await addModuleScripts(page, HANDLER_SCRIPT);
  });

  test("without a handler in the modules tells the user and keeps the modal open", async ({ app, data }) => {
    const handler = await openProcessFor(app, data.SAMPLE_DOCUMENT.PERIOD_JAN_2011, NO_HANDLER);
    await app.processModal.expectTitle(OPEN_CLOSE_PERIODS);
    await app.processModal.execute();
    await expect(app.processModal.messageBar).toContainText(NOT_MIGRATED);
    await expect(app.processModal.title).toBeVisible();
    expect(handler.sent, "the Java handler was called").toBe(false);
  });

  test("runs the handler of a module script with the selection, without a dialog", async ({ app, data, page }) => {
    const period = data.SAMPLE_DOCUMENT.PERIOD_JAN_2011;
    const handler = await openProcessFor(app, period, { javaClassName: HANDLER });

    await expect(page.locator(SUCCESS_TOAST)).toContainText(`${RAN} ${period}`);
    await expect(page.locator(SUCCESS_TOAST)).toContainText("OB.I18N function");
    await expect(app.processModal.title).toBeHidden();
    expect(handler.sent, "the Java handler was called").toBe(false);
  });
});
