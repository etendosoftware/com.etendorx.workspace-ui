import { fireEvent, render, screen, within } from "@testing-library/react";
import DateRangeModal from "../RangeDateModal";
import { formatBrowserDate } from "../../../utils/dateFormatter";
import { DATE_FILTER_MODE } from "../dateFilterSelection";

const { SINGLE, RANGE } = DATE_FILTER_MODE;
// Wednesday, 16 December 2026
const TODAY = new Date(2026, 11, 16);

const renderModal = (props: Record<string, unknown> = {}) => {
  const onConfirm = jest.fn();
  render(<DateRangeModal isOpen onClose={jest.fn()} onConfirm={onConfirm} {...props} />);
  return onConfirm;
};

const relativeSelect = (label: string) =>
  screen.getByRole("combobox", { name: new RegExp(`^${label}: Relative date$`) }) as HTMLSelectElement;
const quantityInput = (label: string) =>
  screen.getByRole("spinbutton", { name: new RegExp(`^${label}: Quantity$`) }) as HTMLInputElement;
const choose = (label: string, option: string) =>
  fireEvent.change(relativeSelect(label), { target: { value: option } });
const typeQuantity = (label: string, value: string) => fireEvent.change(quantityInput(label), { target: { value } });
const confirmButton = () => screen.getByRole("button", { name: /confirm/i });

describe("DateRangeModal - relative dates", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 16, 15, 30));
  });
  afterEach(() => jest.useRealTimers());

  it("offers the options of Classic, in its order, after the fixed date", () => {
    renderModal();
    const names = within(relativeSelect("Date"))
      .getAllByRole("option")
      .map((option) => option.textContent);

    expect(names).toEqual([
      "Fixed date",
      "Today",
      "Yesterday",
      "Tomorrow",
      "Current day of last week",
      "Current day of next week",
      "Current day of last month",
      "Current day of next month",
      "N days ago",
      "N weeks ago",
      "N months ago",
      "N quarters ago",
      "N years ago",
      "N days from now",
      "N weeks from now",
      "N months from now",
      "N quarters from now",
      "N years from now",
    ]);
  });

  it("filters one day with a relative date and shows the day it points to", () => {
    const onConfirm = renderModal();
    choose("Date", "today");

    expect(screen.getByRole("textbox")).toHaveValue(formatBrowserDate(TODAY));
    expect(screen.getByText("Filters: Today")).toBeInTheDocument();
    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledWith(TODAY, null, SINGLE, {
      startRelative: { option: "today" },
      endRelative: null,
    });
  });

  it("asks for the quantity, shows the resulting day and applies from 7 days ago to today", () => {
    const onConfirm = renderModal({ initialMode: RANGE });
    choose("From", "daysAgo");
    expect(quantityInput("From")).toHaveFocus();
    typeQuantity("From", "7");
    choose("To", "today");

    expect(screen.getAllByRole("textbox")[0]).toHaveValue(formatBrowserDate(new Date(2026, 11, 9)));
    expect(screen.getAllByRole("textbox")[1]).toHaveValue(formatBrowserDate(TODAY));
    expect(screen.getByText("Filters: 7 days ago - Today")).toBeInTheDocument();

    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledWith(new Date(2026, 11, 9), TODAY, RANGE, {
      startRelative: { option: "daysAgo", quantity: 7 },
      endRelative: { option: "today" },
    });
  });

  it("combines a fixed date with a relative one, each end on its own", () => {
    const onConfirm = renderModal({ initialMode: RANGE });
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "2026-01-01" } });
    fireEvent.blur(screen.getAllByRole("textbox")[0]);
    choose("To", "tomorrow");
    fireEvent.click(confirmButton());

    expect(onConfirm).toHaveBeenCalledWith(new Date(2026, 0, 1), new Date(2026, 11, 17), RANGE, {
      startRelative: null,
      endRelative: { option: "tomorrow" },
    });
  });

  it.each([
    ["", "empty"],
    ["-1", "negative"],
    ["1001", "above 1000"],
    ["2.5", "not a whole number"],
  ])("reports the quantity %j (%s) and does not allow to confirm it", (value) => {
    const onConfirm = renderModal();
    choose("Date", "weeksAgo");
    typeQuantity("Date", value);

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a whole number from 0 to 1000");
    expect(quantityInput("Date")).toHaveAttribute("aria-invalid", "true");
    expect(confirmButton()).toBeDisabled();
    fireEvent.click(confirmButton());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it.each(["0", "1000", "12"])("accepts the quantity %s", (value) => {
    const onConfirm = renderModal();
    choose("Date", "monthsFromNow");
    typeQuantity("Date", value);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(confirmButton()).toBeEnabled();
    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("allows to confirm again once the quantity is right", () => {
    renderModal();
    choose("Date", "daysAgo");
    expect(confirmButton()).toBeDisabled();
    typeQuantity("Date", "3");
    expect(confirmButton()).toBeEnabled();
  });

  it("replaces the relative date when a date is typed in that end", () => {
    const onConfirm = renderModal();
    choose("Date", "today");
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "2027-03-05" } });
    fireEvent.blur(input);

    expect(relativeSelect("Date")).toHaveValue("");
    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledWith(new Date(2027, 2, 5), null, SINGLE);
  });

  it("replaces the relative date when a day is chosen in the calendar", () => {
    const onConfirm = renderModal();
    choose("Date", "yesterday");
    fireEvent.click(screen.getByTestId("DateRangeModal__day-2026-12-20"));

    expect(relativeSelect("Date")).toHaveValue("");
    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledWith(new Date(2026, 11, 20), null, SINGLE);
  });

  it("goes back to a fixed date and leaves that end empty to type or pick one", () => {
    renderModal();
    choose("Date", "today");
    choose("Date", "");

    expect(relativeSelect("Date")).toHaveValue("");
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("opens with the relative dates of the applied filter", () => {
    renderModal({
      initialMode: RANGE,
      initialStartDate: new Date(2026, 11, 9),
      initialEndDate: TODAY,
      initialStartRelative: { option: "daysAgo", quantity: 7 },
      initialEndRelative: { option: "today" },
    });

    expect(relativeSelect("From")).toHaveValue("daysAgo");
    expect(quantityInput("From")).toHaveValue(7);
    expect(relativeSelect("To")).toHaveValue("today");
    expect(screen.getByText("Filters: 7 days ago - Today")).toBeInTheDocument();
  });

  it("swaps the ends with their relative dates when the end is before the start", () => {
    const onConfirm = renderModal({ initialMode: RANGE });
    choose("From", "today");
    choose("To", "yesterday");
    fireEvent.click(confirmButton());

    expect(onConfirm).toHaveBeenCalledWith(new Date(2026, 11, 15), TODAY, RANGE, {
      startRelative: { option: "yesterday" },
      endRelative: { option: "today" },
    });
  });

  it("clears the relative dates with Clear filters", () => {
    const onConfirm = renderModal({ initialMode: RANGE });
    choose("From", "today");
    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    fireEvent.click(confirmButton());

    expect(relativeSelect("From")).toHaveValue("");
    expect(onConfirm).toHaveBeenCalledWith(null, null, RANGE);
  });

  it("shows the names in the language of the user", () => {
    const spanish: Record<string, string> = {
      "dateModal.relativeDate": "Fecha relativa",
      "dateModal.fixedDate": "Fecha fija",
      "dateModal.relative.today": "Hoy",
      "dateModal.relative.daysAgo": "hace {count} días",
      "dateModal.relative.yearsFromNow": "{count} años desde ahora",
    };
    renderModal({ t: (key: string) => spanish[key] ?? key });

    const select = screen.getByRole("combobox", { name: /Fecha relativa/ });
    const options = within(select).getAllByRole("option");
    expect(options[0]).toHaveTextContent("Fecha fija");
    expect(options[1]).toHaveTextContent("Hoy");
    expect(within(select).getByRole("option", { name: "hace N días" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "N años desde ahora" })).toBeInTheDocument();
  });
});
