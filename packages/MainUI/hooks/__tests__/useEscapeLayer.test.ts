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

import { fireEvent, renderHook } from "@testing-library/react";
import { useEscapeLayer } from "@/hooks/useEscapeLayer";
import { DROPDOWN_PORTAL_ATTRIBUTE } from "@/utils/form/keyboard";

const pressEscape = (target: Element = document.body, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(target, { key: "Escape", ...init });

/** Opens a layer whose Escape closes it, as a modal does. */
const openLayer = () => {
  const onEscape = jest.fn();
  const layer = renderHook(({ active }) => useEscapeLayer(active, onEscape), { initialProps: { active: true } });
  onEscape.mockImplementation(() => layer.rerender({ active: false }));
  return { onEscape, ...layer };
};

/** Adds a popup to the body, outside the layers, and returns a field inside it. */
const addPopup = (configure: (popup: HTMLElement) => void) => {
  const popup = document.createElement("div");
  configure(popup);
  const input = popup.appendChild(document.createElement("input"));
  document.body.appendChild(popup);
  return input;
};

describe("useEscapeLayer", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("closes the layers one by one, from the last opened to the first", () => {
    const layers = [openLayer(), openLayer(), openLayer()];
    const calls = () => layers.map(({ onEscape }) => onEscape.mock.calls.length);

    pressEscape();
    expect(calls()).toEqual([0, 0, 1]);
    pressEscape();
    expect(calls()).toEqual([0, 1, 1]);
    pressEscape();
    expect(calls()).toEqual([1, 1, 1]);
  });

  it("keeps the order of the layers when the handler of one below changes", () => {
    const first = jest.fn();
    const below = renderHook(({ handler }) => useEscapeLayer(true, handler), { initialProps: { handler: first } });
    const top = openLayer();
    const second = jest.fn();
    below.rerender({ handler: second });

    pressEscape();
    expect(top.onEscape).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();

    pressEscape();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("does not pass the key below when the top layer refuses to close", () => {
    const below = openLayer();
    renderHook(() => useEscapeLayer(true, jest.fn()));
    const pageListener = jest.fn();
    document.addEventListener("keydown", pageListener);

    pressEscape();

    expect(below.onEscape).not.toHaveBeenCalled();
    expect(pageListener).not.toHaveBeenCalled();
    document.removeEventListener("keydown", pageListener);
  });

  it("closes a single layer while the key is held down", () => {
    const below = openLayer();
    openLayer();

    pressEscape();
    pressEscape(document.body, { repeat: true });

    expect(below.onEscape).not.toHaveBeenCalled();
  });

  it.each([
    ["a MUI popup", (popup: HTMLElement) => popup.classList.add("MuiModal-root")],
    ["a dropdown list", (popup: HTMLElement) => popup.setAttribute(DROPDOWN_PORTAL_ATTRIBUTE, "id")],
  ])("leaves the key to %s open on top, which closes itself", (_name, configure) => {
    const { onEscape } = openLayer();
    const input = addPopup(configure);
    const onPopupKeyDown = jest.fn();
    input.addEventListener("keydown", onPopupKeyDown);

    pressEscape(input);

    expect(onPopupKeyDown).toHaveBeenCalledTimes(1);
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("ignores other keys and does nothing while it is not active", () => {
    const { onEscape, rerender } = openLayer();

    fireEvent.keyDown(document.body, { key: "Enter" });
    rerender({ active: false });
    pressEscape();

    expect(onEscape).not.toHaveBeenCalled();
  });
});
