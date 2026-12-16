import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { setInstallationDatePatterns, setSessionLocale } from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import DateSelector from "../DateSelector";

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const setup = (props: Record<string, unknown> = {}) => {
  const onChange = jest.fn();
  const onBlur = jest.fn();
  render(<DateSelector label="From" name="dateFrom" value="" onChange={onChange} onBlur={onBlur} {...props} />);
  const input = screen.getByRole("textbox") as HTMLInputElement;
  return { input, onChange, onBlur };
};

describe("ad_reports DateSelector", () => {
  beforeEach(() => {
    setSessionLocale("en_US");
    setInstallationDatePatterns({ date: "dd/MM/yyyy", dateTime: "dd/MM/yyyy HH:mm:ss" });
  });
  afterEach(() => {
    setInstallationDatePatterns(null);
    setSessionLocale(null);
  });

  it("shows the parameter value in the pattern of the installation", () => {
    expect(setup({ value: "30/09/2025" }).input.value).toBe("30/09/2025");
  });

  it("shows an empty field for an empty or unreadable value", () => {
    expect(setup({ value: "" }).input.value).toBe("");
  });

  it("sends the date as dd/MM/yyyy when the typed text is committed with Enter", () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: "5/3/2024" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith({ target: { name: "dateFrom", value: "05/03/2024" } });
  });

  it("commits the typed text on blur and tells the form", () => {
    const { input, onChange, onBlur } = setup();
    fireEvent.change(input, { target: { value: "01/02/2023" } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith({ target: { name: "dateFrom", value: "01/02/2023" } });
    expect(onBlur).toHaveBeenCalled();
  });

  it("shows the error of the application and sends nothing for a text that is not a date", () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: "garbage" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("dateModal.invalidDate")).toBeInTheDocument();
  });

  it("clears the parameter when the text is erased", () => {
    const { input, onChange } = setup({ value: "30/09/2025" });
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith({ target: { name: "dateFrom", value: "" } });
  });

  it("opens the calendar with the button and Alt+ArrowDown, and sends the chosen day", () => {
    const { input, onChange } = setup({ value: "30/09/2025" });

    fireEvent.click(screen.getByRole("button", { name: "common.openDatePicker" }));
    fireEvent.click(screen.getByTestId("DateTimePicker__day-2025-09-15"));
    expect(onChange).toHaveBeenCalledWith({ target: { name: "dateFrom", value: "15/09/2025" } });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: "ArrowDown", altKey: true });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not open the calendar when read only", () => {
    const { input } = setup({ readOnly: true });
    fireEvent.keyDown(input, { key: "ArrowDown", altKey: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
