import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DateTimePicker from "../DateTimePicker";
import { setSessionLocale } from "../../../utils/dateFormatter";

const t = (key: string) => key;

const renderPicker = (props: Partial<React.ComponentProps<typeof DateTimePicker>> = {}) => {
  const anchor = document.createElement("input");
  document.body.appendChild(anchor);
  const onChange = jest.fn();
  const onClose = jest.fn();
  render(
    <DateTimePicker
      mode="date"
      value={new Date(2025, 8, 30)}
      anchorEl={anchor}
      onChange={onChange}
      onClose={onClose}
      t={t}
      {...props}
    />
  );
  return { onChange, onClose, anchor };
};

describe("DateTimePicker", () => {
  afterEach(() => setSessionLocale(null));

  it("names the months and the days in the language of the session, not the browser's", () => {
    setSessionLocale("es_ES");
    renderPicker();

    expect(screen.getByRole("option", { name: "Septiembre" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Lunes" })).toBeInTheDocument();
  });

  it("uses English names when the session is in English", () => {
    setSessionLocale("en_US");
    renderPicker();

    expect(screen.getByRole("option", { name: "September" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Monday" })).toBeInTheDocument();
  });

  it("chooses a date with one click and closes", () => {
    const { onChange, onClose } = renderPicker();

    fireEvent.click(screen.getByTestId("DateTimePicker__day-2025-09-15"));

    const chosen = onChange.mock.calls[0][0] as Date;
    expect([chosen.getFullYear(), chosen.getMonth(), chosen.getDate()]).toEqual([2025, 8, 15]);
    expect(onClose).toHaveBeenCalled();
  });

  it("closes on Escape without choosing anything", () => {
    const { onChange, onClose } = renderPicker();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("moves between days with the arrow keys", () => {
    renderPicker();
    const day = screen.getByTestId("DateTimePicker__day-2025-09-30");

    fireEvent.keyDown(day, { key: "ArrowRight" });

    expect(screen.getByTestId("DateTimePicker__day-2025-10-01")).toHaveAttribute("data-focused-day", "true");
  });

  it("waits for OK when the value has a time, and returns it with the time", () => {
    const { onChange } = renderPicker({ mode: "datetime", value: new Date(2025, 8, 30, 14, 30, 5) });

    fireEvent.change(screen.getByLabelText("datePicker.hours"), { target: { value: "09" } });
    fireEvent.click(screen.getByTestId("DateTimePicker__day-2025-09-12"));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "datePicker.ok" }));

    const chosen = onChange.mock.calls[0][0] as Date;
    expect([chosen.getDate(), chosen.getHours(), chosen.getMinutes(), chosen.getSeconds()]).toEqual([12, 9, 30, 5]);
  });

  it("shows only the clock for a time", () => {
    renderPicker({ mode: "time", value: null });

    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(screen.getByLabelText("datePicker.minutes")).toHaveValue("00");
  });

  it("clears the value", () => {
    const { onChange } = renderPicker();

    fireEvent.click(screen.getByRole("button", { name: "datePicker.clear" }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("keeps both digits when the hour and the minutes are typed one key at a time", async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker({ mode: "datetime", value: new Date(2025, 8, 30, 0, 0, 0) });

    await user.click(screen.getByLabelText("datePicker.hours"));
    await user.keyboard("14");
    await user.click(screen.getByLabelText("datePicker.minutes"));
    await user.keyboard("30");
    await user.click(screen.getByRole("button", { name: "datePicker.ok" }));

    const chosen: Date = onChange.mock.calls[0][0];
    expect([chosen.getHours(), chosen.getMinutes()]).toEqual([14, 30]);
  });
});
