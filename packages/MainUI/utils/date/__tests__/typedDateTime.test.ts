import { setInstallationDatePatterns, setSessionLocale } from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import {
  formatDateTimeText,
  formatTimeText,
  parseTypedDateTime,
  parseTypedTime,
  toDatetimeLocalValue,
} from "../typedDateTime";

describe("typedDateTime", () => {
  beforeEach(() => {
    setSessionLocale("en_US");
    setInstallationDatePatterns({ date: "dd/MM/yyyy", dateTime: "dd/MM/yyyy HH:mm:ss" });
  });
  afterEach(() => {
    setInstallationDatePatterns(null);
    setSessionLocale(null);
  });

  describe("parseTypedTime", () => {
    it("reads HH:mm and HH:mm:ss", () => {
      expect(parseTypedTime("14:30")).toEqual({ hours: 14, minutes: 30, seconds: 0 });
      expect(parseTypedTime(" 9:05:07 ")).toEqual({ hours: 9, minutes: 5, seconds: 7 });
    });

    it("rejects text that is not a 24 hour time", () => {
      expect(parseTypedTime("24:00")).toBeNull();
      expect(parseTypedTime("12:60")).toBeNull();
      expect(parseTypedTime("12:30:60")).toBeNull();
      expect(parseTypedTime("noon")).toBeNull();
    });
  });

  describe("parseTypedDateTime", () => {
    it("reads the date and the time in the pattern of the installation", () => {
      expect(parseTypedDateTime("30/09/2025 14:30:15")).toEqual(new Date(2025, 8, 30, 14, 30, 15));
    });

    it("takes midnight when the time is left out", () => {
      expect(parseTypedDateTime("30/09/2025")).toEqual(new Date(2025, 8, 30, 0, 0, 0));
    });

    it("rejects an empty text, a wrong time, a wrong date and extra words", () => {
      expect(parseTypedDateTime("")).toBeNull();
      expect(parseTypedDateTime("30/09/2025 25:00")).toBeNull();
      expect(parseTypedDateTime("garbage 10:00")).toBeNull();
      expect(parseTypedDateTime("30/09/2025 10:00 extra")).toBeNull();
    });
  });

  describe("formatting", () => {
    it("writes the date and time in the pattern of the installation", () => {
      expect(formatDateTimeText(new Date(2025, 8, 30, 14, 5, 9))).toBe("30/09/2025 14:05:09");
    });

    it("falls back to the browser order when the installation has no pattern", () => {
      setInstallationDatePatterns(null);
      expect(formatDateTimeText(new Date(2025, 8, 30, 14, 5, 9))).toMatch(/14:05:09$/);
    });

    it("pads the time and the value of a datetime-local input", () => {
      expect(formatTimeText(1, 2, 3)).toBe("01:02:03");
      expect(toDatetimeLocalValue(new Date(2025, 0, 2, 3, 4, 5))).toBe("2025-01-02T03:04:05");
    });
  });
});
