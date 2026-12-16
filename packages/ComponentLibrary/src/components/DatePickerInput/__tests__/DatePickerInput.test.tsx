import { fireEvent, render, screen } from "@testing-library/react";
import DatePickerInput from "../DatePickerInput";
import { setInstallationDatePatterns, setSessionLocale } from "../../../utils/dateFormatter";

const t = (key: string) => key;

const setup = (value = "") => {
  const onChange = jest.fn();
  const view = render(<DatePickerInput value={value} onChange={onChange} t={t} label="Date" />);
  const input = screen.getByRole("textbox", { name: "Date" }) as HTMLInputElement;
  return { onChange, input, ...view };
};

describe("DatePickerInput", () => {
  beforeEach(() => {
    setSessionLocale("en_US");
    setInstallationDatePatterns({ date: "dd/MM/yyyy", dateTime: "dd/MM/yyyy HH:mm:ss" });
  });
  afterEach(() => {
    setInstallationDatePatterns(null);
    setSessionLocale(null);
  });

  it("shows an ISO value in the pattern of the installation", () => {
    const { input } = setup("2025-09-30");
    expect(input.value).toBe("30/09/2025");
  });

  it("shows an empty field for an empty value", () => {
    expect(setup("").input.value).toBe("");
  });

  it("shows an empty field for an unreadable value", () => {
    expect(setup("nonsense").input.value).toBe("");
  });

  it("sends the ISO date when the typed text is committed with Enter", () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: "05/03/2024" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith("2024-03-05");
    expect(input).toHaveAttribute("aria-invalid", "false");
  });

  it("commits the typed text when the field loses the focus", () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: "01/02/2023" } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith("2023-02-01");
  });

  it("marks the field as invalid and sends nothing when the text is not a date", () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: "not a date" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("title", "dateModal.invalidDate");
    expect(screen.getByRole("alert")).toHaveTextContent("dateModal.invalidDate");
  });

  it("clears the value when the text is erased", () => {
    const { input, onChange } = setup("2025-09-30");
    fireEvent.change(input, { target: { value: "  " } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith("");
  });

  it("does not commit on blur when nothing was typed", () => {
    const { input, onChange } = setup("2025-09-30");
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("opens the calendar with the button and with Alt+ArrowDown, and closes it with Escape", () => {
    const { input } = setup("2025-09-30");

    fireEvent.click(screen.getByRole("button", { name: "common.openDatePicker" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: "ArrowDown", altKey: true });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("sends the ISO date of the day chosen in the calendar", () => {
    const { onChange } = setup("2025-09-30");
    fireEvent.click(screen.getByRole("button", { name: "common.openDatePicker" }));
    fireEvent.click(screen.getByTestId("DateTimePicker__day-2025-09-15"));

    expect(onChange).toHaveBeenCalledWith("2025-09-15");
  });

  it("ignores Alt+ArrowDown and the button when disabled", () => {
    const onChange = jest.fn();
    render(<DatePickerInput value="" onChange={onChange} t={t} label="Date" disabled />);
    const input = screen.getByRole("textbox", { name: "Date" });

    fireEvent.keyDown(input, { key: "ArrowDown", altKey: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "common.openDatePicker" })).toBeDisabled();
  });
});
