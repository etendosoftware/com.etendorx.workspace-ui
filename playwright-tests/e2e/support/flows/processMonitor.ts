import type { Page, Response } from "@playwright/test";

/** Any request of the monitor of background processes the header makes. */
const PROCESS_MONITOR = /\/api\/erp\/meta\/process-monitor\?/;

/** What the page asked the monitor and which requests failed, from the moment it is called. */
export interface PageWatch {
  /** Responses of the process monitor. */
  monitor: Response[];
  /** Requests of the page that failed (status 400 or more), as "status method url". */
  failed: string[];
}

/**
 * Records the answers of the process monitor and the failed requests of the page. Copilot is an optional module the
 * base has none of, for any role, so its requests are not counted.
 */
export function watchPage(page: Page): PageWatch {
  const watch: PageWatch = { monitor: [], failed: [] };
  page.on("response", (response) => {
    if (PROCESS_MONITOR.test(response.url())) watch.monitor.push(response);
    if (response.url().includes("/api/") && response.status() >= 400 && !response.url().includes("/copilot/")) {
      watch.failed.push(`${response.status()} ${response.request().method()} ${response.url()}`);
    }
  });
  return watch;
}
