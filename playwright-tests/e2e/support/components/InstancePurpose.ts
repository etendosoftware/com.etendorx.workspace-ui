import { expect, type Locator, type Page, type Request } from "@playwright/test";

/** The check the UI makes on every role change: `{ required }` tells whether the modal opens. */
const PURPOSE_CHECK = /\/api\/erp\/meta\/instance-purpose/;
/** The request that gives the session its new role. */
const ROLE_CHANGE = /\/api\/auth\/login$/;
const CHECK_TIMEOUT = 30_000;
const TITLE = "Instance Purpose Configuration";
const CLOSE_LABEL = "close";

/**
 * Matches the first purpose check sent after the role changed. The check of the login can still be on its
 * way when the role changes: its answer is about the previous role.
 */
export function checkOfNewRole(): (request: Pick<Request, "url" | "method">) => boolean {
  let roleChanged = false;
  return (request) => {
    roleChanged ||= ROLE_CHANGE.test(request.url()) && request.method() === "POST";
    return roleChanged && PURPOSE_CHECK.test(request.url());
  };
}

/**
 * The "Instance Purpose Configuration" modal: shown to system-level roles while the instance has no
 * purpose, as in a freshly installed database (CI). Specs close it instead of choosing a purpose,
 * which would change global configuration.
 */
export class InstancePurpose {
  constructor(private readonly page: Page) {}

  private get dialog(): Locator {
    return this.page.getByTestId("BasicModal_Modal").filter({ hasText: TITLE });
  }

  private async close(): Promise<void> {
    await this.dialog.getByRole("button", { name: CLOSE_LABEL, exact: true }).click();
  }

  /**
   * Runs an action that changes the role (e.g. to System Administrator) and closes the modal when
   * the purpose check it triggers says the modal opens. The app checks again when the session settles
   * (the role is set again after the page reloads), and closing the modal only hides it until the next
   * check, so it can open again later and its backdrop then blocks every click: from here on the modal is
   * closed whenever it blocks an action of the spec.
   */
  async runAndDismiss(action: () => Promise<unknown>): Promise<void> {
    const check = this.page.waitForRequest(checkOfNewRole(), { timeout: CHECK_TIMEOUT });
    await action();
    const response = await (await check).response();
    // Without an answer the UI does not open the modal
    const { required }: { required?: boolean } = (await response?.json()) ?? {};
    if (required) {
      await this.close();
      await expect(this.dialog).toBeHidden();
    }
    await this.closeWheneverItOpens();
  }

  /** Registered after the first close, so it does not race the explicit click above. */
  private async closeWheneverItOpens(): Promise<void> {
    await this.page.removeLocatorHandler(this.dialog);
    await this.page.addLocatorHandler(this.dialog, () => this.close());
  }
}
