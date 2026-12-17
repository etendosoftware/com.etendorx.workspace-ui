import type { Locator } from "@playwright/test";
import { expect, test } from "../../support/fixtures";
import { createCompletedInvoices, fetchInvoiceSample } from "../../support/flows/invoices";
import { overrideField } from "../../support/processOverrides";
import { DATASOURCE } from "../../support/registry/datasources";
import { TABS, WINDOW_IDS } from "../../support/registry/windows";

const MODIFY_PAYMENT_PLAN = "Modify Payment Plan";
const OUTSTANDING = "Outstanding";
/** Amount the new row of the plan takes from the only one the invoice has. */
const SPLIT_AMOUNT = 10;
/** Message of the sign validator of the plan (`APRM_DifferentSignError`). */
const DIFFERENT_SIGN = /Only lines with the same sign are allowed/;

/** An amount as the cell editor and the grid show it. */
const shown = (amount: number) => amount.toFixed(2);

/** The Outstanding cell editor of a row of the plan. */
const outstandingOf = (row: Locator) => row.getByRole("textbox", { name: OUTSTANDING, exact: true });

/** Types `amount` in the Outstanding cell of `row` and leaves the cell. */
async function typeOutstanding(row: Locator, amount: string): Promise<void> {
  const cell = outstandingOf(row);
  await cell.fill(amount);
  await cell.press("Tab");
}

/**
 * Modify Payment Plan (APRM) splits the plan of a completed invoice in a grid whose behavior comes from the module file
 * (`newui/ob-aprm-utilities.js`): the validator of Outstanding, which checks the sign and that the rows add up to what
 * is pending; the new row, whose amount is what the others leave; and the totals row. As Classic, when an edit ends,
 * a row is added or removed, every row is validated again, and adding a row keeps what the user typed in the others.
 *
 * The button is hidden in the dictionary of the core (the bank account management module shows its own one): the spec
 * shows it in the metadata the page loads. The process, its request and its answer are real. The spec creates and
 * completes its own sales invoice.
 */
test.describe("Modify Payment Plan - validation across rows, new rows and totals @regression @process", () => {
  test("splits the plan of an invoice in two and validates every row as Classic", async ({ app, api, data, page }) => {
    const override = await overrideField(page, WINDOW_IDS.SALES_INVOICE, data.FIELD.SALES_INVOICE_MODIFY_PAYMENT_PLAN, {
      displayed: true,
    });
    const sample = await fetchInvoiceSample(api, "sales", data.SAMPLE_DOCUMENT.SALES_INVOICE_PENDING);
    const [invoice] = await createCompletedInvoices(api, sample, {
      documentNos: [data.uniqueValue("PRCm")],
      quantities: [3],
      processInvoicesId: data.PROCESS.PROCESS_INVOICES,
    });
    const kept = invoice.total - SPLIT_AMOUNT;

    await app.sidebar.navigateTo("salesInvoice");
    await app.grid.filter("Document No.", invoice.documentNo);
    await app.grid.openRowForm(app.grid.rowWithCell(invoice.documentNo));
    await app.tabs.open("Payment Plan");
    await app.grid.selectRow(shown(invoice.total));
    await app.toolbar.inTab(TABS.SALES_INVOICE_PAYMENT_PLAN).process(MODIFY_PAYMENT_PLAN);
    expect(override.applied).toBeGreaterThan(0);

    const modal = app.processModal.root;
    const execute = app.processModal.executeButton();
    // New rows are added on top: the row the invoice already had is always the last one being edited
    const original = modal
      .getByRole("row")
      .filter({ has: page.getByRole("textbox", { name: OUTSTANDING, exact: true }) })
      .last();
    await expect(outstandingOf(original)).toHaveValue(String(invoice.total));

    // A negative amount on an invoice with a positive one: the validator warns and marks the cell
    await typeOutstanding(original, "-1");
    await expect(page.getByText(DIFFERENT_SIGN)).toBeVisible();
    await page.getByRole("button", { name: /Confirm|OK/ }).click();
    await expect(outstandingOf(original)).toHaveAttribute("aria-invalid", "true");

    // Less than what is pending: the rows no longer add up, so the cell stays marked and the process cannot run
    await typeOutstanding(original, String(kept));
    await expect(outstandingOf(original)).toHaveAttribute("aria-invalid", "true");
    await expect(execute).toBeDisabled();

    // The new row takes what the others leave; once saved, the rows add up and the first one is no longer marked
    await modal.getByRole("button", { name: "Add row", exact: true }).click();
    const adding = modal.getByRole("row").filter({ has: page.getByRole("button", { name: "Save" }) });
    await expect(outstandingOf(adding)).toHaveValue(String(SPLIT_AMOUNT));
    await adding.getByRole("button", { name: "Save" }).click();
    const added = app.grid.rowWithCell(shown(SPLIT_AMOUNT), modal);
    await expect(added).toBeVisible();
    await expect(outstandingOf(original), "adding a row keeps the edit of the others").toHaveValue(String(kept));
    await expect(outstandingOf(original)).not.toHaveAttribute("aria-invalid", "true");
    await expect(execute).toBeEnabled();
    // The totals row of Outstanding (the field's summary function, as Classic) adds up to the invoice again
    await expect(modal.getByRole("row", { name: new RegExp(`Sum: ${shown(invoice.total)}`) })).toBeVisible();

    // Removing it leaves the rows short again
    await added.getByRole("button", { name: "Delete row" }).click();
    await expect(outstandingOf(original)).toHaveAttribute("aria-invalid", "true");
    await expect(execute).toBeDisabled();

    // Split for real: the invoice ends with two rows in its plan. Once the rows added up, the validator set the
    // first row's Expected Amount to its Outstanding (as Classic), so a new row starts at 0 and takes the amount typed
    await modal.getByRole("button", { name: "Add row", exact: true }).click();
    await typeOutstanding(adding, String(SPLIT_AMOUNT));
    await adding.getByRole("button", { name: "Save" }).click();
    await expect(execute).toBeEnabled();
    await app.processModal.execute();
    await app.processModal.waitForClose();
    const plan = await api.fetch(DATASOURCE.SALES_INVOICE_PAYMENT_PLAN, {
      criteria: [{ fieldName: "invoice", operator: "equals", value: invoice.record.id }],
    });
    expect(plan.map((row) => Number(row.amount)).sort((a, b) => a - b)).toEqual([SPLIT_AMOUNT, kept]);
  });
});
