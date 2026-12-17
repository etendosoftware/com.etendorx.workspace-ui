import { expect, test } from "@playwright/test";
import { checkOfNewRole } from "../components/InstancePurpose";

const UI_URL = "https://ui.example";

const request = (method: string, path: string) => ({ method: () => method, url: () => `${UI_URL}${path}` });
const purposeCheck = request("GET", "/api/erp/meta/instance-purpose");
const roleChange = request("POST", "/api/auth/login");

test.describe("checkOfNewRole", () => {
  test("ignores the check of the login and accepts the one sent after the role changed", () => {
    const isCheckOfNewRole = checkOfNewRole();

    expect([purposeCheck, roleChange, purposeCheck].map(isCheckOfNewRole)).toEqual([false, false, true]);
  });

  test("only takes the login request itself for a role change", () => {
    const isCheckOfNewRole = checkOfNewRole();
    const others = [request("OPTIONS", "/api/auth/login"), request("GET", "/api/auth/login-config")];

    expect([...others, purposeCheck].map(isCheckOfNewRole)).toEqual([false, false, false]);
  });

  test("ignores other requests after the role changed", () => {
    const isCheckOfNewRole = checkOfNewRole();
    isCheckOfNewRole(roleChange);

    expect(isCheckOfNewRole(request("GET", "/api/erp/meta/menu"))).toBe(false);
  });
});
