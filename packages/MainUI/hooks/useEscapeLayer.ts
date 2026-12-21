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

import { useEffect, useRef } from "react";
import { DROPDOWN_PORTAL_ATTRIBUTE } from "@/utils/form/keyboard";

const ESCAPE_KEY = "Escape";

/**
 * Popups that open on top of a layer and close themselves with Escape: the MUI ones (record search, menus) and the
 * dropdown lists of the selectors. They are drawn at the end of the body, outside the layer that opened them.
 */
const SELF_CLOSING_POPUP_SELECTOR = `.MuiModal-root, [${DROPDOWN_PORTAL_ATTRIBUTE}]`;

/** The open layers, in the order they were opened: the last one is on top. */
const openLayers: symbol[] = [];

const isInSelfClosingPopup = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(SELF_CLOSING_POPUP_SELECTOR) !== null;

/**
 * Closes a modal layer with Escape, one layer per key press: with several open (a process opened from another
 * process), only the last one opened takes the key, and the next press goes to the one below (ETC-94).
 *
 * The top layer takes the key even when its handler refuses to close (a process that is running), so it never
 * reaches the layers or the form below. A key held down counts as one press.
 *
 * @param active whether the layer is open
 * @param onEscape closes the layer
 */
export function useEscapeLayer(active: boolean, onEscape: () => unknown): void {
  // Read through a ref: a new handler on each render must not move the layer in the stack.
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!active) return;
    const layer = Symbol("escape-layer");
    openLayers.push(layer);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== ESCAPE_KEY || openLayers.at(-1) !== layer || isInSelfClosingPopup(event.target)) return;
      // Capture phase, so the form below does not go back to its grid. The immediate propagation is stopped too:
      // the layers listen on the same node, and the one below is the top one as soon as this one closes.
      event.stopImmediatePropagation();
      if (!event.repeat) onEscapeRef.current();
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      openLayers.splice(openLayers.indexOf(layer), 1);
    };
  }, [active]);
}
