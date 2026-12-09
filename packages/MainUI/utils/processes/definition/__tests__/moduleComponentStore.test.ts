/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import {
  clearModuleComponents,
  createModuleComponentRegistry,
  createOpenComponent,
  type ModuleComponent,
  peekModuleComponent,
  resolveModuleComponent,
  subscribeModuleComponents,
} from "@/utils/processes/definition/moduleComponentStore";
import { createOBShim } from "@/utils/ob/obShim";
import { buildProcessScriptContext } from "@/utils/processes/definition/utils";
import { logger } from "@/utils/logger";

jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));

const Component: ModuleComponent = () => null;
const scope = { callAction: jest.fn(), OB: {} };

describe("module component registry", () => {
  it("registers components by name and lists them in registration order", () => {
    const registry = createModuleComponentRegistry();
    const Other: ModuleComponent = () => null;

    registry.register("ACME_First", Component);
    registry.register("ACME_Second", Other);

    expect(registry.get("ACME_First")).toBe(Component);
    expect(registry.get("ACME_Missing")).toBeUndefined();
    expect(registry.names()).toEqual(["ACME_First", "ACME_Second"]);
  });

  it("replaces the component of a name registered again", () => {
    const registry = createModuleComponentRegistry();
    const Replacement: ModuleComponent = () => null;

    registry.register("ACME_Box", Component);
    registry.register("ACME_Box", Replacement);

    expect(registry.get("ACME_Box")).toBe(Replacement);
  });

  it("rejects a registration without a name or a function", () => {
    const registry = createModuleComponentRegistry();

    expect(() => registry.register("", Component)).toThrow(TypeError);
    expect(() => registry.register("ACME_Box", "not a component" as unknown as ModuleComponent)).toThrow(TypeError);
  });

  it("gives every OB shim its own registry under OB.NewUI.components", () => {
    const first = createOBShim();
    const second = createOBShim();

    first.NewUI.components.register("ACME_Box", Component);

    expect(first.NewUI.components.get("ACME_Box")).toBe(Component);
    expect(second.NewUI.components.get("ACME_Box")).toBeUndefined();
  });
});

describe("openComponent", () => {
  let unsubscribe: () => void;

  beforeEach(() => {
    jest.clearAllMocks();
    unsubscribe = subscribeModuleComponents(jest.fn());
  });

  afterEach(() => {
    clearModuleComponents();
    unsubscribe();
  });

  it("shows the registered component and settles with the value it closes with", async () => {
    const registry = createModuleComponentRegistry();
    registry.register("ACME_Box", Component);
    const openComponent = createOpenComponent(registry, scope);

    const result = openComponent("ACME_Box", { recordId: "R1" });
    const request = peekModuleComponent();

    expect(request).toEqual(
      expect.objectContaining({ name: "ACME_Box", component: Component, props: { recordId: "R1" }, scope })
    );
    resolveModuleComponent(request?.id as number, { processed: true });
    await expect(result).resolves.toEqual({ processed: true });
    expect(peekModuleComponent()).toBeUndefined();
  });

  it("rejects a name no module registered", async () => {
    const openComponent = createOpenComponent(createModuleComponentRegistry(), scope);

    await expect(openComponent("ACME_Missing")).rejects.toThrow('No module registered the component "ACME_Missing"');
  });

  it("settles pending components with undefined when the dialog closes", async () => {
    const registry = createModuleComponentRegistry();
    registry.register("ACME_Box", Component);
    const openComponent = createOpenComponent(registry, scope);

    const result = openComponent("ACME_Box");
    clearModuleComponents();

    await expect(result).resolves.toBeUndefined();
  });

  it("settles with undefined when no host is mounted", async () => {
    unsubscribe();
    const registry = createModuleComponentRegistry();
    registry.register("ACME_Box", Component);

    await expect(createOpenComponent(registry, scope)("ACME_Box")).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });

  it("is in the process script context and on OB.NewUI, bound to that context's registry", async () => {
    const context = buildProcessScriptContext({ token: "t", getCsrfToken: () => "" });
    context.OB.NewUI.components.register("ACME_Box", Component);

    expect(context.OB.NewUI.openComponent).toBe(context.openComponent);
    const result = context.openComponent("ACME_Box", { a: 1 });
    const request = peekModuleComponent();
    expect(request?.scope.OB).toBe(context.OB);
    expect(request?.scope.callAction).toBe(context.callAction);
    resolveModuleComponent(request?.id as number, "done");
    await expect(result).resolves.toBe("done");
  });
});
