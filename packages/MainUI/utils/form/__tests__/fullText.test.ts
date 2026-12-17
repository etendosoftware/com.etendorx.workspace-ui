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

import { FULL_TEXT_ATTRIBUTE, fullTextProps, readCutTexts } from "../fullText";
import { cutText, setElementSize } from "@/utils/testUtils/elementSize";

const LONG_NAME = "Number Of Days Overdue: Group Three";
const LONG_VALUE = "F&B International Group US/A/US Dollar";

/** Builds a field with `html` inside. */
const buildField = (html: string): HTMLElement => {
  const field = document.createElement("div");
  field.innerHTML = html;
  return field;
};

const marked = (text: string) => `<span ${FULL_TEXT_ATTRIBUTE}="">${text}</span>`;

describe("fullTextProps", () => {
  it("marks the element, with its own text by default", () => {
    expect(fullTextProps()).toEqual({ [FULL_TEXT_ATTRIBUTE]: "" });
    expect(fullTextProps(LONG_NAME)).toEqual({ [FULL_TEXT_ATTRIBUTE]: LONG_NAME });
  });
});

describe("readCutTexts", () => {
  it("returns nothing when every text fits", () => {
    expect(readCutTexts(buildField(marked("Currency")))).toBe("");
  });

  it("returns the texts cut by their width, one per line", () => {
    const field = buildField(`${marked(LONG_NAME)}${marked("USD")}${marked(LONG_VALUE)}`);
    cutText(field.children[0]);
    cutText(field.children[2]);

    expect(readCutTexts(field)).toBe(`${LONG_NAME}\n${LONG_VALUE}`);
  });

  it("returns a name cut by its height, when it needs more lines than it can use", () => {
    const field = buildField(marked(LONG_NAME));
    setElementSize(field.children[0], { scrollHeight: 64, clientHeight: 48 });

    expect(readCutTexts(field)).toBe(LONG_NAME);
  });

  it("ignores letters that stick out of their line by a pixel", () => {
    const field = buildField(marked(LONG_NAME));
    setElementSize(field.children[0], { scrollHeight: 17, clientHeight: 16 });

    expect(readCutTexts(field)).toBe("");
  });

  it("finds the cut in an element inside the marked one, such as a tag", () => {
    const field = buildField(`<span ${FULL_TEXT_ATTRIBUTE}=""><b>${LONG_VALUE}</b></span>`);
    cutText(field.querySelector("b") as Element);

    expect(readCutTexts(field)).toBe(LONG_VALUE);
  });

  it("takes the value of an input", () => {
    const field = buildField(`<input ${FULL_TEXT_ATTRIBUTE}="" value="${LONG_NAME}" />`);
    cutText(field.children[0]);

    expect(readCutTexts(field)).toBe(LONG_NAME);
  });

  it("prefers the text given in the mark", () => {
    const field = buildField(`<span ${FULL_TEXT_ATTRIBUTE}="One, Two"><i>One</i><i>Two</i></span>`);
    cutText(field.children[0]);

    expect(readCutTexts(field)).toBe("One, Two");
  });

  it("ignores a cut text that is not marked", () => {
    const field = buildField(`<span>${LONG_NAME}</span>`);
    cutText(field.children[0]);

    expect(readCutTexts(field)).toBe("");
  });
});
