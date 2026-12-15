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
import { SELECT_FIELD_NAME, SelectHarness } from "../../../__testHelpers__/selectTestHarness";
import { FULL_TEXT_ATTRIBUTE } from "@/utils/form/fullText";

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const LONG_VALUE = "F&B International Group US/A/US Dollar";

const renderWithOption = (color?: string) =>
  render(
    <SelectHarness options={[{ id: "1", label: LONG_VALUE, color }]} defaultValues={{ [SELECT_FIELD_NAME]: "1" }} />
  );

describe("Select full text of the chosen value", () => {
  it.each([
    ["a plain value", undefined],
    ["a value drawn as a coloured tag", "#ff0000"],
    ["a value whose colour is not valid", "not-a-colour"],
  ])("marks %s for the tooltip of the field", (_case, color) => {
    renderWithOption(color);

    expect(screen.getByText(LONG_VALUE).closest(`[${FULL_TEXT_ATTRIBUTE}]`)).not.toBeNull();
  });
});
