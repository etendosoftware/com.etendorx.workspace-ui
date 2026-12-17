import { createOBShim } from "@/utils/ob/obShim";
import { isc } from "@/utils/processes/definition/dialogs";
import {
  type ApiReceiver,
  HOOK_PROVIDED_APIS,
  SUPPORTED_APIS,
} from "@/utils/processes/definition/migration/supportedApis";
import { createGridProxy, createViewProxy, isDeferredApi } from "@/utils/processes/definition/scriptProxies";

const noop = () => undefined;
const byName = (a: string, b: string) => a.localeCompare(b);
/** A controller whose every method exists, so every member the proxies can make live is live. */
const anyController = new Proxy({}, { get: () => jest.fn(() => []) });

/**
 * The live members of a proxy, sorted: not deferred, and not one the hooks fill in later (`HOOK_PROVIDED_APIS`, such
 * as the view the platform links to a grid).
 */
const liveMembers = (target: object, receiver: ApiReceiver) =>
  Object.keys(target)
    .filter((key) => !isDeferredApi((target as Record<string, unknown>)[key]))
    .filter((key) => !(HOOK_PROVIDED_APIS[receiver] ?? []).includes(key))
    .sort(byName);

/** The paths of the OB shim, up to three levels. */
function obPaths(target: Record<string, unknown>, prefix = "OB", depth = 1): string[] {
  return Object.entries(target).flatMap(([key, value]) => {
    const path = `${prefix}.${key}`;
    const nested =
      depth < 3 && value && typeof value === "object" && !Array.isArray(value)
        ? obPaths(value as Record<string, unknown>, path, depth + 1)
        : [];
    return [path, ...nested];
  });
}

describe("SUPPORTED_APIS", () => {
  const view = createViewProxy(
    { getValues: () => ({}), setValue: noop },
    { a: { id: "A1", name: "a", dBColumnName: "a" } as never },
    {
      messageBar: { setMessage: noop, hide: noop },
      controller: anyController as never,
      viewController: anyController as never,
      gridResolver: () => anyController as never,
      executeProcess: async () => ({}),
      data: {
        launchingTab: {
          sourceView: { getContextInfo: () => ({}) },
          getSelectedRecords: () => [],
          refresh: noop,
          refreshParents: noop,
          showMessage: noop,
        },
      },
    }
  );

  it.each([
    ["view", () => view],
    ["form", () => view.theForm],
    ["item", () => view.theForm.getItem("a")],
    [
      "grid",
      () =>
        createGridProxy({ rows: [], selectedRecords: [] }, anyController as never, { show: noop, hide: noop } as never),
    ],
  ] as const)("lists exactly the live members of the %s proxy", (receiver, build) => {
    expect([...SUPPORTED_APIS[receiver]].sort(byName)).toEqual(liveMembers(build(), receiver));
  });

  it("lists exactly the isc members", () => {
    expect([...SUPPORTED_APIS.isc].sort(byName)).toEqual(Object.keys(isc).sort(byName));
  });

  it("lists exactly the paths of the OB shim", () => {
    expect([...SUPPORTED_APIS.OB].sort(byName)).toEqual(
      obPaths(createOBShim() as unknown as Record<string, unknown>).sort(byName)
    );
  });
});
