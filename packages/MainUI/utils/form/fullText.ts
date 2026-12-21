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

/** Marks an element whose text can be cut. Its value is the full text, or empty to take it from the element. */
export const FULL_TEXT_ATTRIBUTE = "data-full-text";

/**
 * Props that mark an element whose text can be cut, so the tooltip of its field can show the full text.
 *
 * @param text the full text, when it is not the one the element contains
 */
export const fullTextProps = (text = ""): Record<string, string> => ({ [FULL_TEXT_ATTRIBUTE]: text });

/** Letters can stick out of a tight line box by a pixel or two, which is not a hidden line. */
const HEIGHT_TOLERANCE = 4;

const overflows = (element: Element): boolean =>
  element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight + HEIGHT_TOLERANCE;

/** The text can be cut by the marked element or by one inside it, such as the label of a coloured tag. */
const isCut = (element: HTMLElement): boolean =>
  overflows(element) || Array.from(element.querySelectorAll("*")).some(overflows);

const getFullText = (element: HTMLElement): string => {
  const markedText = element.getAttribute(FULL_TEXT_ATTRIBUTE);
  if (markedText) return markedText;
  if (element instanceof HTMLInputElement) return element.value;
  return element.textContent ?? "";
};

/**
 * Full text of the marked elements that do not fit in their space, one per line.
 *
 * @param root the element that contains them, such as a form field with its name and its control
 * @returns the texts, or an empty string when everything can be read
 */
export const readCutTexts = (root: HTMLElement): string =>
  Array.from(root.querySelectorAll<HTMLElement>(`[${FULL_TEXT_ATTRIBUTE}]`))
    .filter(isCut)
    .map(getFullText)
    .join("\n");
