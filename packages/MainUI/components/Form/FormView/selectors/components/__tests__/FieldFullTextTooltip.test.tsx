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

import { act, fireEvent, render, screen } from "@testing-library/react";
import { FieldFullTextTooltip } from "../FieldFullTextTooltip";
import { fullTextProps } from "@/utils/form/fullText";
import { cutText } from "@/utils/testUtils/elementSize";

const LONG_VALUE = "F&B International Group US/A/US Dollar";
const HELP = "The general ledger of the report";
const SHOW_DELAY = 600;

const Field = ({ help }: { help?: string }) => (
  <FieldFullTextTooltip help={help} className="flex w-full">
    <span {...fullTextProps()}>{LONG_VALUE}</span>
    <input aria-label="General Ledger" />
  </FieldFullTextTooltip>
);

const renderField = ({ help, isCut = true }: { help?: string; isCut?: boolean } = {}) => {
  const view = render(<Field help={help} />);
  const text = screen.getByText(LONG_VALUE);
  if (isCut) cutText(text);
  return { ...view, box: text.parentElement as HTMLElement };
};

const waitShowDelay = () =>
  act(() => {
    jest.advanceTimersByTime(SHOW_DELAY);
  });

describe("FieldFullTextTooltip", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows the full text with the help of the field below when the pointer is over the field", () => {
    const { box } = renderField({ help: HELP });

    fireEvent.mouseEnter(box);
    waitShowDelay();

    expect(screen.getByRole("tooltip").textContent).toBe(`${LONG_VALUE}\n\n${HELP}`);
  });

  it("shows only the full text when the keyboard reaches the field", () => {
    renderField({ help: HELP });

    act(() => screen.getByRole("textbox").focus());
    waitShowDelay();

    expect(screen.getByRole("tooltip").textContent).toBe(LONG_VALUE);
  });

  it("shows only the full text in a field without help", () => {
    const { box } = renderField();

    fireEvent.mouseEnter(box);
    waitShowDelay();

    expect(screen.getByRole("tooltip").textContent).toBe(LONG_VALUE);
  });

  it("leaves the native help alone when everything fits", () => {
    const { box } = renderField({ help: HELP, isCut: false });

    fireEvent.mouseEnter(box);
    waitShowDelay();

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(box).not.toHaveAttribute("title");
  });

  it("keeps the layout classes of the field", () => {
    expect(renderField().box).toHaveClass("flex", "w-full");
  });
});
