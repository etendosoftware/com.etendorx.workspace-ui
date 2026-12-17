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

import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, type UseFormReturn } from "react-hook-form";
import type { Field, ProcessParameter } from "@workspaceui/api-client/src/api/types";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import GenericSelector from "../GenericSelector";

jest.mock("../RadioSelector", () => ({
  __esModule: true,
  default: () => <div data-testid="radio-selector" />,
}));

const PARAMETER_NAME = "DocumentNo";
const PARAMETER_LABEL = "Document No.";
const TYPED_VALUE = "1000123";

const buildParameter = (overrides: Partial<ProcessParameter> = {}): ProcessParameter =>
  ({ id: "P-1", name: PARAMETER_NAME, reference: FIELD_REFERENCE_CODES.STRING.id, ...overrides }) as ProcessParameter;

interface RenderOptions {
  parameter?: ProcessParameter;
  readOnly?: boolean;
  field?: Field;
  defaultValues?: Record<string, unknown>;
}

const renderSelector = ({ parameter = buildParameter(), readOnly, field, defaultValues = {} }: RenderOptions = {}) => {
  const form: { current: UseFormReturn | null } = { current: null };
  const Wrapper = () => {
    const methods = useForm({ defaultValues });
    form.current = methods;
    return (
      <FormProvider {...methods}>
        <GenericSelector parameter={parameter} readOnly={readOnly} field={field} />
      </FormProvider>
    );
  };
  render(<Wrapper />);
  return { form, input: screen.queryByRole("textbox") };
};

describe("GenericSelector (process text parameter)", () => {
  it("draws the text input of the form, named after the parameter", () => {
    const { input } = renderSelector();

    expect(input).toHaveAttribute("aria-label", PARAMETER_NAME);
    expect(input).toHaveClass("h-10.5", "border-b-2");
    expect(input).not.toHaveClass("rounded-md");
  });

  it("names the input after the form field when the parameter comes mapped", () => {
    const { input } = renderSelector({ field: { name: PARAMETER_LABEL, isMandatory: true } as Field });

    expect(input).toHaveAttribute("aria-label", PARAMETER_LABEL);
    expect(input).toHaveAttribute("aria-required", "true");
  });

  it("writes what the user types into the parameter value", () => {
    const { form, input } = renderSelector();

    fireEvent.change(input as HTMLElement, { target: { value: TYPED_VALUE } });

    expect(form.current?.getValues(PARAMETER_NAME)).toBe(TYPED_VALUE);
  });

  it("shows the identifier of the value when there is one", () => {
    const { input } = renderSelector({
      defaultValues: { [PARAMETER_NAME]: "ID-1", [`${PARAMETER_NAME}$_identifier`]: "Shown" },
    });

    expect(input).toHaveValue("Shown");
  });

  it("clears the value with the clear button of the form input", () => {
    const { form } = renderSelector({ defaultValues: { [PARAMETER_NAME]: TYPED_VALUE } });

    fireEvent.click(screen.getByRole("button"));

    expect(form.current?.getValues(PARAMETER_NAME)).toBe("");
  });

  it("looks disabled like a form field on a read-only parameter, keeping its value", () => {
    const { form, input } = renderSelector({ readOnly: true, defaultValues: { [PARAMETER_NAME]: TYPED_VALUE } });

    expect(input).toBeDisabled();
    expect(input).toHaveClass("border-dotted", "cursor-not-allowed");
    expect(input).toHaveValue(TYPED_VALUE);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(form.current?.getValues(PARAMETER_NAME)).toBe(TYPED_VALUE);
  });

  it("draws the radio buttons for a list reference", () => {
    renderSelector({ parameter: buildParameter({ reference: FIELD_REFERENCE_CODES.LIST_17.id }) });

    expect(screen.getByTestId("radio-selector")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("renders nothing for a parameter without a name", () => {
    const { input } = renderSelector({ parameter: buildParameter({ name: "" }) });

    expect(input).not.toBeInTheDocument();
  });
});
