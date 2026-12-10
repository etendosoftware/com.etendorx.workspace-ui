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

import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import {
  clearModuleComponents,
  createModuleComponentRegistry,
  createOpenComponent,
  type ModuleComponent,
  type ModuleComponentProps,
} from "@/utils/processes/definition/moduleComponentStore";
import ModuleComponentHost, { MODULE_SCOPE_ATTRIBUTE, useModuleComponentRequest } from "../ModuleComponentHost";
import type { ModuleComponentKit } from "../kit";

jest.mock("@/contexts/language", () => ({ useLanguage: () => ({ language: "es_ES" }) }));
jest.mock("@/stores/userStore", () => ({
  useUserStore: (selector: (state: { user: { id: string } }) => unknown) => selector({ user: { id: "100" } }),
}));
jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } }));

const LABELS = { en: { pack: "Pack" }, es: { pack: "Empacar" } };

/** A module-style component: it reads its props and the kit, and closes with a result. */
const PackButton: ModuleComponent = (props: ModuleComponentProps) => {
  const kit = props.kit as ModuleComponentKit;
  const t = kit.labels(LABELS);
  return kit.html`<button type="button" onClick=${() => props.onClose({ packed: props.recordId })}>
    ${t("pack")} ${kit.user.id}
  </button>`;
};

const Broken: ModuleComponent = () => {
  throw new Error("module bug");
};

function openWith(component: ModuleComponent, props: Record<string, unknown> = {}) {
  const registry = createModuleComponentRegistry();
  registry.register("ACME_Component", component);
  return createOpenComponent(registry, { callAction: jest.fn(), OB: {} })("ACME_Component", props);
}

/** Renders the host the way the process dialog does: for the pending request, if any. */
function Dialog({ openTab = jest.fn() }: { openTab?: (tabId: string, recordId: string) => void }) {
  const request = useModuleComponentRequest();
  return request ? <ModuleComponentHost request={request} openTab={openTab} /> : null;
}

describe("ModuleComponentHost", () => {
  afterEach(() => clearModuleComponents());

  it("renders the opened component with its props and kit, and settles openComponent on close", async () => {
    render(<Dialog />);
    let result: Promise<unknown> = Promise.resolve();
    act(() => {
      result = openWith(PackButton, { recordId: "R1" });
    });

    fireEvent.click(screen.getByRole("button", { name: "Empacar 100" }));

    await expect(result).resolves.toEqual({ packed: "R1" });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders the component inside the element its module CSS is scoped to", () => {
    render(<Dialog />);
    act(() => {
      openWith(PackButton, { recordId: "R1" });
    });

    const button = screen.getByRole("button", { name: "Empacar 100" });
    expect(button.closest(`[${MODULE_SCOPE_ATTRIBUTE}]`)).not.toBeNull();
  });

  it("closes a component that fails while rendering, without breaking the dialog", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    render(<Dialog />);
    let result: Promise<unknown> = Promise.resolve();
    act(() => {
      result = openWith(Broken);
    });

    await expect(result).resolves.toBeUndefined();
  });

  it("reports no request while nothing is open", () => {
    const { result } = renderHook(() => useModuleComponentRequest());

    expect(result.current).toBeUndefined();
  });
});
