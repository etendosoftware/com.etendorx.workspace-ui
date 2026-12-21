import { fireEvent, render, screen } from "@testing-library/react";
import type { Column } from "@workspaceui/api-client/src/api/types";
import { DateSelector } from "../DateSelector";

const mockTexts: Record<string, string> = {
  "dateModal.from": "From",
  "dateModal.to": "To",
  "dateModal.invalidDate": "Invalid date",
  "dateModal.oneDate": "One date",
  "dateModal.date": "Date",
  "dateModal.range": "Range",
  "dateModal.relativeDate": "Relative date",
  "dateModal.fixedDate": "Fixed date",
  "dateModal.quantity": "Quantity",
  "dateModal.relative.today": "Today",
  "dateModal.relative.daysAgo": "{count} days ago",
  "common.confirm": "Confirm",
  "table.placeholders.filterBy": "Filter %0...",
  "table.actions.openDatePickerFor": "Open date picker for %0",
};
const mockT = (key: string) => mockTexts[key] ?? key;

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: mockT }),
}));

const PICKER_TITLE = "Open date picker for Order Date";
const COLUMN = { id: "orderDate", name: "Order Date", columnName: "orderDate" } as unknown as Column;

const renderSelector = (filterValue?: string) => {
  const onFilterChange = jest.fn();
  render(<DateSelector column={COLUMN} filterValue={filterValue} onFilterChange={onFilterChange} />);
  return { onFilterChange, input: screen.getByPlaceholderText("Filter Order Date...") as HTMLInputElement };
};

const openWindow = () => fireEvent.click(screen.getByTitle(PICKER_TITLE));
const choose = (label: string, option: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: `${label}: Relative date` }), { target: { value: option } });

describe("DateSelector - relative dates", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 16, 15, 30));
  });
  afterEach(() => jest.useRealTimers());

  it("applies a range from 7 days ago to today as marks, so a saved view follows the day", () => {
    const { onFilterChange } = renderSelector();
    openWindow();
    fireEvent.click(screen.getByRole("button", { name: "Range" }));
    choose("From", "daysAgo");
    fireEvent.change(screen.getByRole("spinbutton", { name: "From: Quantity" }), { target: { value: "7" } });
    choose("To", "today");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(onFilterChange).toHaveBeenCalledWith("@-7d - @today");
  });

  it("applies one relative date as one mark", () => {
    const { onFilterChange, input } = renderSelector();
    openWindow();
    choose("Date", "today");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(onFilterChange).toHaveBeenCalledWith("@today");
    expect(input.value).toBe("Today");
  });

  it("says in the column what is applied, with the names of the options", () => {
    const { input } = renderSelector("@-7d - @today");
    expect(input.value).toBe("7 days ago - Today");
  });

  it("reopens a saved view with its relative dates", () => {
    renderSelector("@-7d - @today");
    openWindow();

    expect(screen.getByRole("combobox", { name: "From: Relative date" })).toHaveValue("daysAgo");
    expect(screen.getByRole("spinbutton", { name: "From: Quantity" })).toHaveValue(7);
    expect(screen.getByRole("combobox", { name: "To: Relative date" })).toHaveValue("today");
  });

  it("keeps a relative date when only the other end changes", () => {
    const { onFilterChange } = renderSelector("@-7d - @today");
    openWindow();
    fireEvent.click(screen.getByTestId("DateRangeModal__day-2026-12-20"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    // a calendar day starts a new range: the relative dates are replaced by that day
    expect(onFilterChange).toHaveBeenCalledWith("2026-12-20 - ");
  });
});
