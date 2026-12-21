import { expect, type Locator, type Page } from "@playwright/test";
import type { SampleRecord } from "../registry/data";
import { fetchedIds, runAndWaitForFieldOptions, runAndWaitForFormInitialization } from "../wait";
import { atLevel, exactText, standaloneText, type TabLevel } from "./level";

const FIELD_TIMEOUT = 15_000;
const CALLOUT_TIMEOUT = 60_000;
const VERIFY_TIMEOUT = 2_000;
const RETRY_TIMEOUT = 30_000;
/** Search box shown inside the dropdown of selectors with many options (list or table selectors). */
const OPTION_SEARCH = 'input[aria-label="Search options"]:visible, input[placeholder="Search..."]:visible';
const CLEAR_SELECTION = "Clear selection";
const OPTION_ITEM_PREFIX = "OptionItem__";
const OPTION_ITEMS = `[data-testid^="${OPTION_ITEM_PREFIX}"]`;
/** Controls of a read-only field: disabled inputs and buttons, and selectors marked aria-disabled. */
const DISABLED_CONTROLS =
  'input:disabled:not([type="hidden"]), textarea:disabled, button:disabled, [aria-disabled="true"]';
/** Clickable box of a selector: its tab stop, or the tab stop the form suspended. */
const SELECTOR_TRIGGER = 'div[tabindex="0"], div[data-original-tab-index="0"]';

/** Options to locate a field when the header and a child tab are both on screen. */
export interface FieldOptions {
  level?: TabLevel;
  /** Open the dropdown by field id (`ChevronDown__<AD_Field_ID>`) when the label is not unique or not exposed. */
  fieldId?: string;
}

/** Options to pick an option with the keyboard. */
export interface KeyboardPickOptions extends FieldOptions {
  /** Text typed in the dropdown search box. */
  search: string;
  /** Wait for the FormInitialization callout the selection fires. */
  callout?: boolean;
}

/** Options to pick a dropdown option. */
export interface SelectOptions extends FieldOptions {
  /** Text typed in the dropdown search box (when it has one) to narrow the options. */
  search?: string;
  /** Match the option text exactly (default) or as a substring. */
  exact?: boolean;
  /** Wait for the FormInitialization callout the selection fires. */
  callout?: boolean;
}

/**
 * Form fields located by their accessible label (the field name shown in the form).
 *
 * `fill` types like a user: Playwright fires the same input events as real typing, so React
 * state and callouts stay in sync. Do not set `value` through the native setter.
 */
export class FormField {
  constructor(private readonly page: Page) {}

  /** Field wrapper (label + control), identified by its help text reference `<name>-help`. */
  container(name: string): Locator {
    return this.page.locator(`[aria-describedby="${name}-help"]`);
  }

  /**
   * Field wrapper by property name (`data-form-field-name="<hqlName>"`). A field hidden by its
   * display logic is unmounted, so `toBeHidden()` on it proves the logic hid it.
   */
  byName(hqlName: string): Locator {
    return this.page.locator(`[data-form-field-name="${hqlName}"]`);
  }

  /**
   * Asserts whether a field (by property name) is read-only. Read-only controls render disabled:
   * inputs, text areas and switches with `disabled`, selectors with `aria-disabled="true"`.
   */
  async expectReadOnly(hqlName: string, readOnly: boolean): Promise<void> {
    const field = this.byName(hqlName);
    await expect(field, `field ${hqlName} is not shown`).toBeVisible({ timeout: FIELD_TIMEOUT });
    const disabledControls = field.locator(DISABLED_CONTROLS);
    if (readOnly) {
      await expect(disabledControls.first(), `field ${hqlName} should be read-only`).toBeAttached();
    } else {
      await expect(disabledControls, `field ${hqlName} should be editable`).toHaveCount(0);
    }
  }

  /** Yes/No field (rendered as a switch) by label. */
  switch(label: string, { level = "header" }: FieldOptions = {}): Locator {
    return atLevel(this.page.getByRole("switch", { name: label, exact: true }).filter({ visible: true }), level);
  }

  /** Turns a Yes/No field on or off, waiting until it shows that state. */
  async setSwitch(label: string, on: boolean, options?: FieldOptions): Promise<void> {
    const control = this.switch(label, options);
    const checked = String(on);
    if ((await control.getAttribute("aria-checked")) !== checked) {
      await control.click();
    }
    await expect(control).toHaveAttribute("aria-checked", checked);
  }

  /** The `<label>` element of a field. */
  label(name: string): Locator {
    return this.container(name).locator("label");
  }

  /** Text, number or date input by label. */
  input(label: string, { level = "header" }: FieldOptions = {}): Locator {
    return atLevel(this.page.locator(`input[aria-label="${label}"]:visible`), level);
  }

  /**
   * Dropdown trigger (list, table, search selectors) by label: its tab stop, also while the form
   * keeps it suspended (`data-original-tab-index`). A form section that collapses for a moment
   * while loading suspends the tab stops of the fields inside, and a selector trigger is not
   * always given it back when the section expands again; a click still opens it.
   */
  selector(label: string, { level = "header" }: FieldOptions = {}): Locator {
    return atLevel(this.page.locator(`[aria-label="${label}"]:visible`), level)
      .locator(SELECTOR_TRIGGER)
      .first();
  }

  /**
   * Input by field id: `TextInput__<AD_Field_ID>`, a stable domain id. Use it when the label
   * repeats on screen (e.g. the quantity of a line while the header is shown).
   */
  inputById(fieldId: string): Locator {
    return this.page.getByTestId(`TextInput__${fieldId}`).filter({ visible: true }).first();
  }

  /** Replaces the value of the input of a field id, waiting until it is editable. */
  async fillById(fieldId: string, value: string): Promise<void> {
    const input = this.inputById(fieldId);
    await input.waitFor({ state: "visible", timeout: FIELD_TIMEOUT });
    await input.fill(value);
  }

  /** Replaces the value of an input. */
  async fill(label: string, value: string, options?: FieldOptions): Promise<void> {
    const input = this.input(label, options);
    await input.waitFor({ state: "visible", timeout: FIELD_TIMEOUT });
    await input.fill(value);
  }

  /** Picks the option whose text is `optionText` (exactly, unless `exact: false`). */
  async select(label: string, optionText: string, options: SelectOptions = {}): Promise<void> {
    const text = options.exact === false ? optionText : exactText(optionText);
    await this.openSelector(label, options);
    await this.typeInOptionSearch(options.search);
    await this.clickOption(this.page.locator(OPTION_ITEMS).filter({ hasText: text }), options.callout);
  }

  /** Picks an option by its record id (`OptionItem__<id>`), for records from the data registry. */
  async selectById(label: string, optionId: string, options: SelectOptions = {}): Promise<void> {
    await this.openSelector(label, options);
    await this.typeInOptionSearch(options.search);
    await this.clickOption(this.page.getByTestId(`${OPTION_ITEM_PREFIX}${optionId}`), options.callout);
  }

  /**
   * Picks an option with the keyboard: searches, waits for the option, moves down to it with
   * ArrowDown and presses Enter. The dropdown highlights its first option when it opens, and the
   * search can match several options ("1 (Spain)" also matches "2.1 (Spain)"), so the option is
   * reached by its position among the matches. Use
   * it where the search box overlaps the options, so a pointer click would not reach the option
   * (product selectors). With `callout`, waits for the FormInitialization response the selection
   * fires (e.g. the product price), listening from right before the key press so an earlier
   * response is not taken for it.
   */
  async pickWithKeyboard(label: string, optionId: string, options: KeyboardPickOptions): Promise<void> {
    await this.openSelector(label, options);
    await this.typeInOptionSearch(options.search);
    const position = await this.visibleOptionIndex(optionId);
    const search = this.page.locator(OPTION_SEARCH).first();
    const select = async () => {
      for (let press = 0; press < position; press++) {
        await search.press("ArrowDown");
      }
      await this.page.keyboard.press("Enter");
    };
    if (options.callout) {
      await runAndWaitForFormInitialization(this.page, select, CALLOUT_TIMEOUT);
      return;
    }
    await select();
  }

  /**
   * Picks a sample record with the keyboard and verifies the field shows it, retrying both:
   * right after saving a header the form re-renders the record, which can close the dropdown
   * or reset the selection.
   */
  async pickWithKeyboardAndVerify(label: string, record: SampleRecord, options: FieldOptions = {}): Promise<void> {
    await expect(async () => {
      await this.pickWithKeyboard(label, record.id, { ...options, search: record.name });
      await this.expectToContain(label, standaloneText(record.name), { ...options, timeout: VERIFY_TIMEOUT });
    }).toPass({ timeout: RETRY_TIMEOUT });
  }

  /** Asserts the text shown by a field (selected option or input value). */
  async expectToContain(
    label: string,
    text: string | RegExp,
    { level = "header", timeout }: FieldOptions & { timeout?: number } = {}
  ): Promise<void> {
    await expect(atLevel(this.page.locator(`[aria-label="${label}"]:visible`), level)).toContainText(text, {
      timeout,
    });
  }

  /** Opens the dropdown of a field and waits for its first options. */
  async openOptions(label: string, options: FieldOptions = {}): Promise<void> {
    await this.openSelector(label, options);
    await this.page.locator(OPTION_ITEMS).first().waitFor({ state: "visible", timeout: FIELD_TIMEOUT });
  }

  /** Texts of the options the open dropdown shows, in order. */
  private async shownOptions(): Promise<string[]> {
    const texts = await this.page.locator(OPTION_ITEMS).filter({ visible: true }).allInnerTexts();
    return texts.map((text) => text.trim());
  }

  /**
   * Opens the dropdown of a field, checks the options the server answers with and the ones it shows, and closes it.
   * The answer is checked too because the dropdown may keep the previous options on screen for an instant.
   * @param property - Property of the field in the request; the label, as in the parameters of a process, by default.
   */
  async expectOptions(label: string, expected: readonly SampleRecord[], property = label): Promise<void> {
    const response = await runAndWaitForFieldOptions(this.page, property, () => this.openOptions(label));
    expect(fetchedIds(await response.json()).sort(), `options of ${label} in the answer`).toEqual(
      expected.map((record) => record.id).sort()
    );
    await expect
      .poll(async () => (await this.shownOptions()).sort(), { message: `options shown by ${label}` })
      .toEqual(expected.map((record) => record.name).sort());
    await this.closeOptions();
  }

  /** Searches `search` in the dropdown of a field, checks the options it shows are exactly `expected`, and closes it. */
  async expectSearchedOptions(label: string, search: string, expected: readonly string[]): Promise<void> {
    await this.openOptions(label);
    await this.typeInOptionSearch(search);
    await expect
      .poll(async () => (await this.shownOptions()).sort(), { message: `options of ${label} for "${search}"` })
      .toEqual([...expected].sort());
    await this.closeOptions();
  }

  /** Empties a selector with its clear icon, which shows while the pointer is over it. */
  async clearSelection(label: string, { level = "header" }: FieldOptions = {}): Promise<void> {
    const field = atLevel(this.page.locator(`[aria-label="${label}"]:visible`), level);
    await field.hover();
    await field.getByRole("button", { name: CLEAR_SELECTION, exact: true }).click();
  }

  /** Scrolls the open dropdown to its last option, where it loads the next ones. */
  async scrollOptionsToEnd(): Promise<void> {
    await this.page
      .locator(OPTION_ITEMS)
      .filter({ visible: true })
      .last()
      .evaluate((item) => {
        const list = item.closest("ul");
        if (list) {
          list.scrollTop = list.scrollHeight;
        }
      });
  }

  /** Closes the open dropdown without picking an option. */
  async closeOptions(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.page.locator(OPTION_ITEMS).filter({ visible: true })).toHaveCount(0);
  }

  /**
   * Opens a dropdown. The trigger can re-render while a callout runs: click re-resolves it and
   * scrolls it into view by itself.
   */
  private async openSelector(label: string, options: FieldOptions): Promise<void> {
    const trigger = options.fieldId
      ? this.page.getByTestId(`ChevronDown__${options.fieldId}`)
      : this.selector(label, options);
    await trigger.first().click({ timeout: FIELD_TIMEOUT });
  }

  /** Position of an option among the visible ones, once it is shown. */
  private async visibleOptionIndex(optionId: string): Promise<number> {
    const testId = `${OPTION_ITEM_PREFIX}${optionId}`;
    await this.page.getByTestId(testId).waitFor({ state: "visible", timeout: FIELD_TIMEOUT });
    const shown = await this.page
      .locator(OPTION_ITEMS)
      .filter({ visible: true })
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-testid")));
    return shown.indexOf(testId);
  }

  private async typeInOptionSearch(search: string | undefined): Promise<void> {
    if (search === undefined) {
      return;
    }
    const input = this.page.locator(OPTION_SEARCH).first();
    await input.waitFor({ state: "visible", timeout: FIELD_TIMEOUT });
    await input.fill(search);
  }

  private async clickOption(option: Locator, callout = false): Promise<void> {
    const first = option.first();
    await first.waitFor({ state: "visible", timeout: FIELD_TIMEOUT });
    if (callout) {
      await runAndWaitForFormInitialization(this.page, () => first.click(), CALLOUT_TIMEOUT);
      return;
    }
    await first.click();
  }
}
