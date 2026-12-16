import { describe, expect, it } from "vitest";
import { occurrences } from "./recurrence";
import { convert, formatMoney, money } from "./money";

describe("occurrences", () => {
  it("clamps day 31 to short months", () => {
    expect(occurrences({ kind: "monthly", dayOfMonth: 31, start: "2027-01-01" }, "2027-01-01", "2027-04-30")).toEqual([
      "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30",
    ]);
  });
  it("respects end dates and weekly weekdays", () => {
    expect(occurrences({ kind: "weekly", weekday: 6, start: "2026-12-01", end: "2026-12-20" }, "2026-12-01", "2026-12-31")).toEqual([
      "2026-12-05", "2026-12-12", "2026-12-19",
    ]);
  });
  it("yearly and once", () => {
    expect(occurrences({ kind: "yearly", month: 2, day: 29, start: "2027-01-01" }, "2027-01-01", "2028-12-31")).toEqual(["2027-02-28", "2028-02-29"]);
    expect(occurrences({ kind: "once", date: "2027-03-01" }, "2027-01-01", "2027-02-01")).toEqual([]);
  });
});

describe("money", () => {
  const rates = [{ base: "EUR" as const, quote: "ALL" as const, rateMicros: 97_400_000, effectiveDate: "2026-12-12" }];
  it("converts both ways with one rounding", () => {
    expect(convert(money(1_000, "EUR"), "ALL", rates)).toEqual(money(97_400, "ALL"));
    expect(convert(money(97_400, "ALL"), "EUR", rates)).toEqual(money(1_000, "EUR"));
  });
  it("refuses floats", () => {
    expect(() => money(1.5, "ALL")).toThrow();
  });
  it("formats lek without decimals and euro with cents", () => {
    expect(formatMoney(money(27_307_600, "ALL"), "en")).toBe("273,076 L");
    expect(formatMoney(money(-12_345, "EUR"), "en")).toBe("−€123.45");
  });
});
