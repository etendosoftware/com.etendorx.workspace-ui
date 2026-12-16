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

import { act, fireEvent, render, screen } from "@testing-library/react";
import { cutText } from "@/utils/testUtils/elementSize";
import { MultiSelect } from "../MultiSelect";

jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const LONG_LABEL = "EM_ESLU_C_Aum_With_A_Long_Name";
const PLACEHOLDER = "Filter Column...";
const SHOW_DELAY = 600;

const renderSelect = (selectedValues: string[] = []) =>
  render(
    <MultiSelect
      options={[{ id: "1", label: LONG_LABEL }]}
      selectedValues={selectedValues}
      onSelectionChange={jest.fn()}
      placeholder={PLACEHOLDER}
      enableTextFilterLogic
    />
  );

/** Rests the pointer over the label for as long as the tooltip needs to show. */
const hoverLabel = () => {
  fireEvent.mouseEnter(screen.getByText(LONG_LABEL).parentElement as HTMLElement);
  act(() => {
    jest.advanceTimersByTime(SHOW_DELAY);
  });
};

describe("MultiSelect — full text of cut labels", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows the full name of an option that is cut", () => {
    renderSelect();
    fireEvent.click(screen.getByText(PLACEHOLDER));
    cutText(screen.getByText(LONG_LABEL));

    hoverLabel();

    expect(screen.getByRole("tooltip")).toHaveTextContent(LONG_LABEL);
  });

  it("shows no tooltip for an option that fits", () => {
    renderSelect();
    fireEvent.click(screen.getByText(PLACEHOLDER));

    hoverLabel();

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("shows the full name of the selected value when it is cut", () => {
    renderSelect(["1"]);
    cutText(screen.getByText(LONG_LABEL));

    hoverLabel();

    expect(screen.getByRole("tooltip")).toHaveTextContent(LONG_LABEL);
  });
});
