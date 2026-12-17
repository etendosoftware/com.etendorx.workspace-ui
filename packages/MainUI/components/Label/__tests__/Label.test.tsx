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

import { render, screen } from "@testing-library/react";
import Label from "../index";
import { FULL_TEXT_ATTRIBUTE } from "@/utils/form/fullText";

const LONG_NAME = "Number Of Days Overdue: Group Three";

describe("Label", () => {
  it("lets a long name use up to three lines and marks it for the tooltip of its field", () => {
    render(<Label htmlFor="group" name={LONG_NAME} />);

    const label = screen.getByText(LONG_NAME);
    expect(label).toHaveClass("line-clamp-3", "break-words");
    expect(label).not.toHaveClass("truncate");
    expect(label).toHaveAttribute(FULL_TEXT_ATTRIBUTE, "");
  });
});
