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

import { findTypedOption } from "../typeToSelect";

const toOptions = (titles: string[]) => titles.map((title) => ({ id: title, value: title, title }));

const ROLES = toOptions([
  "QA Testing Admin",
  "F&B España - Sales",
  "F&B US - Sales",
  "System Administrator",
  "Finance",
]);

const typedTitle = (typedText: string, currentId?: string) => findTypedOption(ROLES, currentId, typedText)?.title;

describe("findTypedOption", () => {
  it("goes to the first option that starts with the letter, not to one that contains it", () => {
    expect(typedTitle("s")).toBe("System Administrator");
  });

  it("does not tell upper case from lower case", () => {
    expect(typedTitle("S")).toBe("System Administrator");
  });

  it("goes to the next option that starts with the letter and starts again from the top", () => {
    expect(typedTitle("f", "F&B España - Sales")).toBe("F&B US - Sales");
    expect(typedTitle("f", "F&B US - Sales")).toBe("Finance");
    expect(typedTitle("f", "Finance")).toBe("F&B España - Sales");
  });

  it("takes the same letter pressed several times as moving to the next option", () => {
    expect(typedTitle("ff", "F&B España - Sales")).toBe("F&B US - Sales");
  });

  it("goes to the first option that starts with several letters", () => {
    expect(typedTitle("f&b u", "QA Testing Admin")).toBe("F&B US - Sales");
  });

  it("keeps the current option while it matches several letters", () => {
    expect(typedTitle("f&b", "F&B US - Sales")).toBe("F&B US - Sales");
  });

  it("finds nothing when no other option starts with the text", () => {
    expect(typedTitle("z")).toBeUndefined();
    expect(typedTitle("sz")).toBeUndefined();
    expect(typedTitle("s", "System Administrator")).toBeUndefined();
    expect(findTypedOption([], undefined, "s")).toBeUndefined();
  });
});
