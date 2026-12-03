import type { Menu } from "@workspaceui/api-client/src/api/types";
import { PROCESS_MONITOR_WINDOW_ID, PROCESS_REQUEST_WINDOW_ID } from "../constants";
import { menuHasMonitorWindow } from "../menuAccess";

const entry = (id: string, windowId?: string, children?: Menu[]): Menu => ({ id, name: id, windowId, children });

describe("menuHasMonitorWindow", () => {
  it("finds the Process Monitor window in a nested folder", () => {
    expect(
      menuHasMonitorWindow([entry("a", undefined, [entry("b", undefined, [entry("c", PROCESS_MONITOR_WINDOW_ID)])])])
    ).toBe(true);
  });

  it("finds the Process Request window", () => {
    expect(menuHasMonitorWindow([entry("a", PROCESS_REQUEST_WINDOW_ID)])).toBe(true);
  });

  it("is false for a menu with other windows only", () => {
    expect(menuHasMonitorWindow([entry("a", "143", [entry("b", "181")])])).toBe(false);
  });

  it("is false for an empty or missing menu", () => {
    expect(menuHasMonitorWindow([])).toBe(false);
    expect(menuHasMonitorWindow(undefined)).toBe(false);
  });
});
