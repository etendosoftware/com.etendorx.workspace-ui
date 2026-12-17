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
import { FormProvider, type UseFormReturn, useForm } from "react-hook-form";
import { UnifiedNumericSelector } from "../NumericSelector";
import { createMockField, FIELD_REFERENCES } from "../test-utils/decimal-test-helpers";

const FIELD_NAME = "actualPayment";
const field = createMockField(FIELD_REFERENCES.DECIMAL, FIELD_NAME);

/** Renders the selector in a form and gives back the form, so the test sets values as a script would. */
const renderSelector = () => {
  let form: UseFormReturn<Record<string, unknown>> | undefined;
  const Wrapper = () => {
    const methods = useForm<Record<string, unknown>>({ defaultValues: { [FIELD_NAME]: null } });
    form = methods;
    return (
      <FormProvider {...methods}>
        <UnifiedNumericSelector field={field} />
      </FormProvider>
    );
  };
  render(<Wrapper />);
  if (!form) throw new Error("form not rendered");
  return form;
};

describe("NumericSelector - a value set while the field has the focus", () => {
  it("shows the value a script sets while the field is focused and leaving it is not a change", () => {
    const form = renderSelector();
    const input = screen.getByRole("textbox");
    const setValue = jest.spyOn(form, "setValue");

    fireEvent.focus(input);
    act(() => {
      form.setValue(FIELD_NAME, 700);
    });
    setValue.mockClear();

    expect(input).toHaveValue("700.00");
    fireEvent.blur(input);

    expect(setValue).not.toHaveBeenCalled();
    expect(form.getValues(FIELD_NAME)).toBe(700);
  });

  it("keeps what the user typed when a value arrives after typing", () => {
    const form = renderSelector();
    const input = screen.getByRole("textbox");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "30" } });
    act(() => {
      form.setValue(FIELD_NAME, 700);
    });

    expect(input).toHaveValue("30");
  });
});
