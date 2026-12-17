import { expect, type Page, type Request } from "@playwright/test";

/** The check the UI makes on every role change: `{ required }` tells whether the modal opens. */
const PURPOSE_CHECK = /\/api\/erp\/meta\/instance-purpose/;
/** The session the UI reloads when the role changes, before it checks the purpose for the new role. */
const SESSION_RELOAD = /\/api\/erp\/meta\/session(\?|$)/;
const CHECK_TIMEOUT = 30_000;
const TITLE = "Instance Purpose Configuration";
const CLOSE_LABEL = "close";

/**
 * The "Instance Purpose Configuration" modal: shown to system-level roles while the instance has no
 * purpose, as in a freshly installed database (CI). Specs close it instead of choosing a purpose,
 * which would change global configuration.
 */
export class InstancePurpose {
  constructor(private readonly page: Page) {}

  /**
   * Runs an action that changes the role (e.g. to System Administrator) and closes the modal when
   * the purpose check of the new role says the modal opens.
   *
   * Only a check sent after the session reload of the role change counts: the check of the role
   * before (the one of the login) can still be in flight when the action starts, and it answers
   * `required: false` for a role that is not system-level.
   */
  async runAndDismiss(action: () => Promise<unknown>): Promise<void> {
    let sessionReloaded = false;
    const check = this.page.waitForRequest(
      (request: Request) => {
        if (SESSION_RELOAD.test(request.url())) {
          sessionReloaded = true;
          return false;
        }
        return sessionReloaded && PURPOSE_CHECK.test(request.url());
      },
      { timeout: CHECK_TIMEOUT }
    );
    await action();
    const response = await (await check).response();
    const { required } = ((await response?.json()) ?? {}) as { required?: boolean };
    if (!required) {
      return;
    }
    const dialog = this.page.getByTestId("BasicModal_Modal").filter({ hasText: TITLE });
    await dialog.getByRole("button", { name: CLOSE_LABEL, exact: true }).click();
    await expect(dialog).toBeHidden();
  }
}
