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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/** Size of an element, as the browser reports it. jsdom has no layout, so every size is 0 unless it is set here. */
interface ElementSize {
  scrollWidth?: number;
  clientWidth?: number;
  scrollHeight?: number;
  clientHeight?: number;
}

/** Gives `element` the size a browser would report. */
export const setElementSize = (element: Element, size: ElementSize): void => {
  for (const [property, value] of Object.entries(size)) {
    Object.defineProperty(element, property, { configurable: true, value });
  }
};

/** Makes the text of `element` wider than the space it has, so it ends in an ellipsis. */
export const cutText = (element: Element): void => setElementSize(element, { scrollWidth: 300, clientWidth: 100 });
