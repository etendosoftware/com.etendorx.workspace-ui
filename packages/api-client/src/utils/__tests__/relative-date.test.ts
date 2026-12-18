import {
  formatRelativeMark,
  hasRelativeMark,
  isValidRelativeQuantity,
  MAX_RELATIVE_QUANTITY,
  parseRelativeMark,
  RELATIVE_OPTIONS,
  type RelativeDate,
  resolveRelativeDate,
  resolveRelativeMarks,
} from "../relative-date";

// Wednesday, 16 December 2026, in the middle of the day: the time must not matter
const NOW = new Date(2026, 11, 16, 15, 42, 10);

const iso = (date: Date | null) =>
  date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    : null;

const resolve = (relative: RelativeDate, now = NOW) => iso(resolveRelativeDate(relative, now));

describe("relative dates", () => {
  describe("resolveRelativeDate", () => {
    it.each([
      ["today", "2026-12-16"],
      ["yesterday", "2026-12-15"],
      ["tomorrow", "2026-12-17"],
      ["lastWeekDay", "2026-12-09"],
      ["nextWeekDay", "2026-12-23"],
      ["lastMonthDay", "2026-11-16"],
      ["nextMonthDay", "2027-01-16"],
    ] as const)("the fixed option %s is %s", (option, expected) => {
      expect(resolve({ option })).toBe(expected);
    });

    it.each([
      [{ option: "daysAgo", quantity: 7 }, "2026-12-09"],
      [{ option: "weeksAgo", quantity: 2 }, "2026-12-02"],
      [{ option: "monthsAgo", quantity: 3 }, "2026-09-16"],
      [{ option: "quartersAgo", quantity: 1 }, "2026-09-16"],
      [{ option: "yearsAgo", quantity: 1 }, "2025-12-16"],
      [{ option: "daysFromNow", quantity: 20 }, "2027-01-05"],
      [{ option: "weeksFromNow", quantity: 1 }, "2026-12-23"],
      [{ option: "monthsFromNow", quantity: 2 }, "2027-02-16"],
      [{ option: "quartersFromNow", quantity: 2 }, "2027-06-16"],
      [{ option: "yearsFromNow", quantity: 1 }, "2027-12-16"],
    ] as const)("%j is %s", (relative, expected) => {
      expect(resolve(relative)).toBe(expected);
    });

    it("zero days ago is today", () => {
      expect(resolve({ option: "daysAgo", quantity: 0 })).toBe("2026-12-16");
    });

    it("keeps the last day of a shorter month", () => {
      const endOfMarch = new Date(2026, 2, 31);
      expect(resolve({ option: "lastMonthDay" }, endOfMarch)).toBe("2026-02-28");
      expect(resolve({ option: "monthsAgo", quantity: 1 }, new Date(2026, 4, 31))).toBe("2026-04-30");
      expect(resolve({ option: "monthsFromNow", quantity: 1 }, new Date(2026, 0, 31))).toBe("2026-02-28");
    });

    it("goes from a leap day to the last day of February in a year that is not leap", () => {
      expect(resolve({ option: "yearsAgo", quantity: 1 }, new Date(2028, 1, 29))).toBe("2027-02-28");
      expect(resolve({ option: "yearsAgo", quantity: 4 }, new Date(2028, 1, 29))).toBe("2024-02-29");
    });

    it("crosses the change of year", () => {
      expect(resolve({ option: "daysAgo", quantity: 20 }, new Date(2026, 0, 5))).toBe("2025-12-16");
      expect(resolve({ option: "nextMonthDay" }, new Date(2026, 11, 31))).toBe("2027-01-31");
    });

    it("returns null for an option with N and no valid quantity", () => {
      expect(resolveRelativeDate({ option: "daysAgo" }, NOW)).toBeNull();
      expect(resolveRelativeDate({ option: "daysAgo", quantity: -1 }, NOW)).toBeNull();
      expect(resolveRelativeDate({ option: "daysAgo", quantity: 1001 }, NOW)).toBeNull();
      expect(resolveRelativeDate({ option: "daysAgo", quantity: 1.5 }, NOW)).toBeNull();
    });
  });

  describe("quantity", () => {
    it("accepts the whole numbers from 0 to 1000", () => {
      expect(isValidRelativeQuantity(0)).toBe(true);
      expect(isValidRelativeQuantity(MAX_RELATIVE_QUANTITY)).toBe(true);
    });

    it("rejects the rest", () => {
      for (const value of [-1, 1001, 2.5, Number.NaN, "7", null, undefined]) {
        expect(isValidRelativeQuantity(value)).toBe(false);
      }
    });
  });

  describe("marks", () => {
    it("writes and reads back every option", () => {
      for (const { id, needsQuantity } of RELATIVE_OPTIONS) {
        const relative: RelativeDate = needsQuantity ? { option: id, quantity: 12 } : { option: id };
        const mark = formatRelativeMark(relative);
        expect(mark).not.toBeNull();
        expect(parseRelativeMark(mark as string)).toEqual(relative);
      }
    });

    it("writes the marks of the examples", () => {
      expect(formatRelativeMark({ option: "today" })).toBe("@today");
      expect(formatRelativeMark({ option: "daysAgo", quantity: 7 })).toBe("@-7d");
      expect(formatRelativeMark({ option: "monthsFromNow", quantity: 2 })).toBe("@+2m");
    });

    it("has no mark for an incomplete relative date", () => {
      expect(formatRelativeMark({ option: "weeksAgo" })).toBeNull();
      expect(formatRelativeMark({ option: "weeksAgo", quantity: 1001 })).toBeNull();
    });

    it("does not read text that is not a mark", () => {
      for (const text of ["", "today", "@", "@nowhere", "@-7", "@-7x", "@-12345d", "2026-12-16", "@-7d extra"]) {
        expect(parseRelativeMark(text)).toBeNull();
      }
    });

    it("lists the fixed options before the ones with a quantity, as Classic", () => {
      expect(RELATIVE_OPTIONS).toHaveLength(17);
      expect(RELATIVE_OPTIONS.slice(0, 7).every((option) => !option.needsQuantity)).toBe(true);
      expect(RELATIVE_OPTIONS.slice(7).every((option) => option.needsQuantity)).toBe(true);
    });
  });

  describe("resolveRelativeMarks", () => {
    it("turns the marks of a range into the days", () => {
      expect(resolveRelativeMarks("@-7d - @today", NOW)).toBe("2026-12-09 - 2026-12-16");
    });

    it("works with one open end and with one date alone", () => {
      expect(resolveRelativeMarks(" - @+1m", NOW)).toBe(" - 2027-01-16");
      expect(resolveRelativeMarks("@yesterday - ", NOW)).toBe("2026-12-15 - ");
      expect(resolveRelativeMarks("@today", NOW)).toBe("2026-12-16");
    });

    it("mixes a fixed date and a relative one", () => {
      expect(resolveRelativeMarks("2026-01-01 - @today", NOW)).toBe("2026-01-01 - 2026-12-16");
    });

    it("leaves a value with no marks as it is", () => {
      for (const value of ["2026-12-01 - 2026-12-31", "2026-12-01", ">=01/12/2026", "", "a@today1"]) {
        expect(resolveRelativeMarks(value, NOW)).toBe(value);
      }
    });

    it("follows the current day: the same value gives another day tomorrow", () => {
      const tomorrow = new Date(2026, 11, 17, 9, 0, 0);
      expect(resolveRelativeMarks("@-7d - @today", tomorrow)).toBe("2026-12-10 - 2026-12-17");
    });

    it("detects the marks", () => {
      expect(hasRelativeMark("@-7d - @today")).toBe(true);
      expect(hasRelativeMark("2026-12-01 - 2026-12-31")).toBe(false);
      expect(hasRelativeMark("@-7d")).toBe(true);
      expect(hasRelativeMark("@-7d")).toBe(true);
    });
  });
});
