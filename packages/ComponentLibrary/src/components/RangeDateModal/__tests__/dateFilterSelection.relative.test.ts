import {
  applyDayToSelection,
  applyRelativeToSelection,
  buildDateFilterValue,
  changeSelectionMode,
  DATE_FILTER_MODE,
  formatDateFilterLabel,
  formatRelativeLabel,
  isRelativeIncomplete,
  orderRange,
  parseDateFilterValue,
} from "../dateFilterSelection";

const { SINGLE, RANGE } = DATE_FILTER_MODE;
// Wednesday, 16 December 2026
const NOW = new Date(2026, 11, 16, 12, 0);
const day = (month: number, date: number, year = 2026) => new Date(year, month - 1, date);

const english: Record<string, string> = {
  "dateModal.from": "From",
  "dateModal.to": "To",
  "dateModal.relative.today": "Today",
  "dateModal.relative.daysAgo": "{count} days ago",
  "dateModal.relative.monthsFromNow": "{count} months from now",
};
const t = (key: string) => english[key] ?? key;

describe("date filter value with relative dates", () => {
  it("keeps the relative ends as marks, not as the day they point to", () => {
    const value = buildDateFilterValue({
      mode: RANGE,
      start: day(12, 9),
      end: day(12, 16),
      startRelative: { option: "daysAgo", quantity: 7 },
      endRelative: { option: "today" },
    });
    expect(value).toBe("@-7d - @today");
  });

  it("mixes a fixed end with a relative one", () => {
    expect(
      buildDateFilterValue({ mode: RANGE, start: day(1, 1), end: day(12, 16), endRelative: { option: "today" } })
    ).toBe("2026-01-01 - @today");
    expect(
      buildDateFilterValue({ mode: RANGE, start: day(12, 16), end: null, startRelative: { option: "today" } })
    ).toBe("@today - ");
  });

  it("writes one relative date alone in one-date mode", () => {
    expect(
      buildDateFilterValue({ mode: SINGLE, start: day(12, 16), end: null, startRelative: { option: "today" } })
    ).toBe("@today");
  });

  it("writes nothing for a relative date that is not complete", () => {
    expect(buildDateFilterValue({ mode: SINGLE, start: null, end: null, startRelative: { option: "daysAgo" } })).toBe(
      ""
    );
    expect(
      buildDateFilterValue({ mode: RANGE, start: null, end: null, endRelative: { option: "daysAgo", quantity: 2000 } })
    ).toBe("");
  });

  it("keeps the fixed dates as they were written before", () => {
    expect(buildDateFilterValue({ mode: RANGE, start: day(10, 1), end: day(10, 31) })).toBe("2026-10-01 - 2026-10-31");
    expect(buildDateFilterValue({ mode: SINGLE, start: day(10, 13), end: null })).toBe("2026-10-13");
  });
});

describe("parseDateFilterValue with relative dates", () => {
  it("reads a range of marks with the days they point to now", () => {
    expect(parseDateFilterValue("@-7d - @today", NOW)).toEqual({
      mode: RANGE,
      start: day(12, 9),
      end: day(12, 16),
      startRelative: { option: "daysAgo", quantity: 7 },
      endRelative: { option: "today" },
    });
  });

  it("reads one mark as one relative date", () => {
    expect(parseDateFilterValue("@yesterday", NOW)).toEqual({
      mode: SINGLE,
      start: day(12, 15),
      end: null,
      startRelative: { option: "yesterday" },
    });
  });

  it("reads open ends and mixed ends", () => {
    expect(parseDateFilterValue(" - @+2m", NOW)).toEqual({
      mode: RANGE,
      start: null,
      end: day(2, 16, 2027),
      endRelative: { option: "monthsFromNow", quantity: 2 },
    });
    expect(parseDateFilterValue("2026-01-01 - @today", NOW)).toEqual({
      mode: RANGE,
      start: day(1, 1),
      end: day(12, 16),
      endRelative: { option: "today" },
    });
  });

  it("gives another day for the same saved value on another day", () => {
    const tomorrow = new Date(2026, 11, 17, 8, 0);
    expect(parseDateFilterValue("@-7d - @today", tomorrow)?.start).toEqual(day(12, 10));
  });

  it("reads back what it builds", () => {
    const selection = parseDateFilterValue("@-3w - @+1y", NOW);
    expect(selection).not.toBeNull();
    expect(buildDateFilterValue(selection!)).toBe("@-3w - @+1y");
  });

  it("does not read a text with a mark that is not one", () => {
    expect(parseDateFilterValue("@nowhere", NOW)).toBeNull();
    expect(parseDateFilterValue("@-7x - @today", NOW)).toBeNull();
    expect(parseDateFilterValue("@-2000d - @today", NOW)).toBeNull();
  });

  it("still reads the values saved with fixed dates", () => {
    expect(parseDateFilterValue("2026-10-01 - 2026-10-31", NOW)).toEqual({
      mode: RANGE,
      start: day(10, 1),
      end: day(10, 31),
    });
  });
});

describe("labels of relative dates", () => {
  it("puts the quantity in the text, and N in the list", () => {
    expect(formatRelativeLabel({ option: "daysAgo", quantity: 7 }, t)).toBe("7 days ago");
    expect(formatRelativeLabel({ option: "daysAgo" }, t, "N")).toBe("N days ago");
    expect(formatRelativeLabel({ option: "today" }, t)).toBe("Today");
  });

  it("says what the filter applies, with the names of the options", () => {
    const range = parseDateFilterValue("@-7d - @today", NOW)!;
    expect(formatDateFilterLabel(range, t)).toBe("7 days ago - Today");
    expect(formatDateFilterLabel(parseDateFilterValue("@today", NOW)!, t)).toBe("Today");
    expect(formatDateFilterLabel(parseDateFilterValue(" - @+2m", NOW)!, t)).toBe("To 2 months from now");
    expect(formatDateFilterLabel(parseDateFilterValue("@-7d - ", NOW)!, t)).toBe("From 7 days ago");
  });
});

describe("selection with relative dates", () => {
  it("sets the relative date of one end and the day it points to", () => {
    const selection = applyRelativeToSelection(
      { mode: RANGE, start: null, end: null },
      "start",
      { option: "weeksAgo", quantity: 2 },
      NOW
    );
    expect(selection.start).toEqual(day(12, 2));
    expect(selection.startRelative).toEqual({ option: "weeksAgo", quantity: 2 });
  });

  it("leaves the end empty while the quantity is missing", () => {
    const selection = applyRelativeToSelection(
      { mode: SINGLE, start: null, end: null },
      "start",
      { option: "daysAgo" },
      NOW
    );
    expect(selection.start).toBeNull();
    expect(isRelativeIncomplete(selection.startRelative)).toBe(true);
  });

  it("removes the relative date with null", () => {
    const withRelative = applyRelativeToSelection(
      { mode: SINGLE, start: null, end: null },
      "start",
      { option: "today" },
      NOW
    );
    expect(applyRelativeToSelection(withRelative, "start", null, NOW)).toEqual({
      mode: SINGLE,
      start: null,
      end: null,
    });
  });

  it("drops the relative date of the end that a calendar day replaces", () => {
    const range = parseDateFilterValue("@-7d - @today", NOW)!;
    const afterSecondPick = applyDayToSelection(range, day(12, 20));
    // a third pick starts a new range
    expect(afterSecondPick).toEqual({ mode: RANGE, start: day(12, 20), end: null });

    const open = parseDateFilterValue("@-7d - ", NOW)!;
    const closed = applyDayToSelection(open, day(12, 20));
    expect(closed.startRelative).toEqual({ option: "daysAgo", quantity: 7 });
    expect(closed.endRelative).toBeUndefined();
    expect(closed.end).toEqual(day(12, 20));
  });

  it("swaps the relative dates together with the ends", () => {
    const swapped = orderRange({
      mode: RANGE,
      start: day(12, 16),
      end: day(12, 9),
      startRelative: { option: "today" },
      endRelative: { option: "daysAgo", quantity: 7 },
    });
    expect(swapped).toEqual({
      mode: RANGE,
      start: day(12, 9),
      end: day(12, 16),
      startRelative: { option: "daysAgo", quantity: 7 },
      endRelative: { option: "today" },
    });
  });

  it("keeps the relative start and drops the relative end when it goes to one date", () => {
    const range = parseDateFilterValue("@-7d - @today", NOW)!;
    const single = changeSelectionMode(range, SINGLE);
    expect(single).toEqual({
      mode: SINGLE,
      start: day(12, 9),
      end: null,
      startRelative: { option: "daysAgo", quantity: 7 },
    });
  });
});
