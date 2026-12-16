import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { buildRows, detectDateFormat, guessMapping, markDuplicates, parseDate, readAmount } from "./import";
import { money } from "./money";

describe("parseCsv", () => {
  it("reads quoted fields with commas, escaped quotes and line breaks", () => {
    const t = parseCsv('﻿Date,Description,Amount\r\n2026-12-01,"Shop, ""Corner""",-12.50\r\n2026-12-02,"Two\nlines",5\r\n');
    expect(t.delimiter).toBe(",");
    expect(t.headers).toEqual(["Date", "Description", "Amount"]);
    expect(t.rows).toEqual([
      ["2026-12-01", 'Shop, "Corner"', "-12.50"],
      ["2026-12-02", "Two\nlines", "5"],
    ]);
  });

  it("detects semicolons used by European banks and pads short rows", () => {
    const t = parseCsv("Data;Përshkrimi;Shuma\n01.12.2026;Qiraja;-38.000,00\n02.12.2026;Kafe\n");
    expect(t.delimiter).toBe(";");
    expect(t.rows[1]).toEqual(["02.12.2026", "Kafe", ""]);
  });
});

describe("dates", () => {
  it("detects the format from the values", () => {
    expect(detectDateFormat(["2026-12-01", "2026-12-31"])).toBe("YMD");
    expect(detectDateFormat(["01/12/2026", "31/12/2026"])).toBe("DMY");
    expect(detectDateFormat(["12/01/2026", "12/31/2026"])).toBe("MDY");
    expect(detectDateFormat(["01.12.2026", "02.12.2026"])).toBe("DMY"); // ambiguous: day first
  });

  it("rejects impossible dates", () => {
    expect(parseDate("31.12.2026", "DMY")).toBe("2026-12-31");
    expect(parseDate("31.02.2026", "DMY")).toBeNull();
    expect(parseDate("yesterday", "DMY")).toBeNull();
    expect(parseDate("5/1/26", "MDY")).toBe("2026-05-01");
  });
});

describe("readAmount", () => {
  it("reads bank-style negatives", () => {
    expect(readAmount("(12.50)", "EUR")?.minor).toBe(-1250);
    expect(readAmount("12.50-", "EUR")?.minor).toBe(-1250);
    expect(readAmount("+1.234,56", "EUR")?.minor).toBe(123456);
    expect(readAmount("abc", "EUR")).toBeNull();
    expect(readAmount("", "EUR")).toBeNull();
  });
});

describe("mapping and rows", () => {
  it("guesses columns from Albanian headers and builds rows with issues", () => {
    const t = parseCsv("Data;Përshkrimi;Shuma\n01.12.2026;Qiraja;-38.000,00\n32.12.2026;Bad;-1\n02.12.2026;Free;0\n03.12.2026;Kafe;x");
    const m = guessMapping(t, "ALL");
    expect([m.date, m.description, m.amount, m.mode, m.dateFormat]).toEqual([0, 1, 2, "single", "DMY"]);
    const rows = buildRows(t, m);
    expect(rows[0]).toMatchObject({ line: 2, date: "2026-12-01", description: "Qiraja", issue: null });
    expect(rows[0].amount?.minor).toBe(-3_800_000);
    expect(rows.slice(1).map((r) => r.issue)).toEqual(["date", "zero", "amount"]);
  });

  it("combines separate money in and money out columns", () => {
    const t = parseCsv("Date,Details,Money in,Money out\n2026-12-01,Salary,1000,\n2026-12-02,Shop,,25.10");
    const m = guessMapping(t, "EUR");
    expect(m.mode).toBe("split");
    expect(buildRows(t, m).map((r) => r.amount?.minor)).toEqual([100_000, -2_510]);
  });

  it("can flip signs for banks that show spending as positive", () => {
    const t = parseCsv("Date,Details,Amount\n2026-12-02,Shop,25");
    const m = { ...guessMapping(t, "EUR"), flip: true };
    expect(buildRows(t, m)[0].amount?.minor).toBe(-2_500);
  });
});

describe("markDuplicates", () => {
  const t = parseCsv("Date,Details,Amount\n2026-12-02,Rent,-380\n2026-12-05,Coffee,-2\n2026-12-05,Coffee,-2\n2026-12-06,Other,-380");
  const rows = buildRows(t, guessMapping(t, "EUR"));

  it("flags rows the ledger already has within a day, and repeats inside the file", () => {
    const marked = markDuplicates(rows, [{ date: "2026-12-01", amount: money(-38_000, "EUR") }]);
    expect(marked.map((r) => r.duplicateOf)).toEqual(["ledger", null, "file", null]);
  });

  it("matches each ledger entry only once", () => {
    const marked = markDuplicates(rows, [{ date: "2026-12-05", amount: money(-200, "EUR") }]);
    expect(marked.map((r) => r.duplicateOf)).toEqual([null, "ledger", "file", null]);
  });
});
