import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { UnifiedNumericSelector } from "../NumericSelector";
import { createMockField, FIELD_REFERENCES } from "../test-utils/decimal-test-helpers";

const FIELD_NAME = "netUnitPrice";
const field = createMockField(FIELD_REFERENCES.DECIMAL, FIELD_NAME);

const Wrapper = ({ children, initial }: { children: React.ReactNode; initial?: number }) => {
  const methods = useForm({ defaultValues: { [FIELD_NAME]: initial ?? null } });
  return <FormProvider {...methods}>{children}</FormProvider>;
};

/**
 * The selector passes every event to the callback the caller gave it: the form view uses them to run the
 * callout of the field as the user types and leaves it (ETC-63).
 */
describe("NumericSelector - callbacks of the caller", () => {
  it("calls onChange for every number typed", () => {
    const onChange = jest.fn();
    render(
      <Wrapper>
        <UnifiedNumericSelector field={field} onChange={onChange} />
      </Wrapper>
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "12" } });

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("calls onFocus when the field is entered", () => {
    const onFocus = jest.fn();
    render(
      <Wrapper initial={5}>
        <UnifiedNumericSelector field={field} onFocus={onFocus} />
      </Wrapper>
    );

    fireEvent.focus(screen.getByRole("textbox"));

    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it("calls onBlur when the field is left", () => {
    const onBlur = jest.fn();
    render(
      <Wrapper initial={5}>
        <UnifiedNumericSelector field={field} onBlur={onBlur} />
      </Wrapper>
    );
    const input = screen.getByRole("textbox");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.blur(input);

    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("calls onBlur also when the expression typed cannot be evaluated", () => {
    const onBlur = jest.fn();
    render(
      <Wrapper>
        <UnifiedNumericSelector field={field} onBlur={onBlur} />
      </Wrapper>
    );
    const input = screen.getByRole("textbox");

    fireEvent.change(input, { target: { value: "=2*" } });
    fireEvent.blur(input);

    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue("=2*");
  });

  it("calls onClear when the clear button is pressed", () => {
    const onClear = jest.fn();
    render(
      <Wrapper initial={5}>
        <UnifiedNumericSelector field={field} onClear={onClear} />
      </Wrapper>
    );

    fireEvent.click(screen.getByRole("button"));

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("does not need any callback", () => {
    render(
      <Wrapper initial={5}>
        <UnifiedNumericSelector field={field} />
      </Wrapper>
    );
    const input = screen.getByRole("textbox");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "9" } });
    fireEvent.blur(input);

    expect(input).toHaveValue("9.00");
  });
});
