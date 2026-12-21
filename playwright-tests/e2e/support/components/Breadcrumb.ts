import { expect, type Locator, type Page } from "@playwright/test";

const DEFAULT_TIMEOUT = 15_000;
const RECORD_TIMEOUT = 20_000;
const DIGITS = /(\d+)/;

/**
 * Breadcrumb of the active window.
 *
 * Inactive windows stay mounted with `visibility: hidden`, so only the visible breadcrumb is
 * considered: a hidden one may contain the same text earlier in the DOM.
 */
export class Breadcrumb {
  constructor(private readonly page: Page) {}

  get root(): Locator {
    // The accessible name follows the language of the session ("Breadcrumb", "Ruta de navegación")
    return this.page.getByRole("navigation", { name: /^(Breadcrumb|Ruta de navegación)$/ }).filter({ visible: true });
  }

  /**
   * Document number of the open record (e.g. "800023"): the first run of digits in the
   * breadcrumb, whose last item is the record identifier. Waits until the record is shown.
   */
  async documentNumber(timeout = RECORD_TIMEOUT): Promise<string> {
    let documentNumber: string | undefined;
    await expect(async () => {
      const texts = await this.root.getByRole("listitem").allTextContents();
      documentNumber = texts.map((text) => text.match(DIGITS)?.[1]).find(Boolean);
      expect(documentNumber, "the breadcrumb shows no document number").toBeDefined();
    }).toPass({ timeout });
    return documentNumber as string;
  }

  /** Waits until the active breadcrumb shows `text`. */
  async waitFor(text: string | RegExp, timeout = DEFAULT_TIMEOUT): Promise<void> {
    await this.root.getByText(text).first().waitFor({ state: "visible", timeout });
  }
}
