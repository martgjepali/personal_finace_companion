import { describe, expect, it } from "vitest";
import { demoLedger } from "./demo-ledger";
import { money } from "./money";
import {
  clearLocalData,
  csvCell,
  decimal,
  exportRows,
  NOTIFY_DEFAULTS,
  readNotify,
  toCsv,
  toJson,
  zoneChoices,
  zoneCity,
  zoneOffset,
} from "./settings";

describe("readNotify", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(readNotify(null)).toEqual(NOTIFY_DEFAULTS);
    expect(readNotify("{not json")).toEqual(NOTIFY_DEFAULTS);
    expect(readNotify("42")).toEqual(NOTIFY_DEFAULTS);
  });
  it("keeps valid values and drops invalid ones", () => {
    expect(readNotify(JSON.stringify({ bills: false, billsLead: 7, weekly: "yes", renewals: 0 }))).toEqual({
      ...NOTIFY_DEFAULTS,
      bills: false,
      billsLead: 7,
    });
    expect(readNotify(JSON.stringify({ billsLead: 5 })).billsLead).toBe(3);
  });
});

describe("time zones", () => {
  it("puts the device zone first when it isn't a common one", () => {
    expect(zoneChoices("Asia/Tokyo")[0]).toBe("Asia/Tokyo");
    expect(zoneChoices("Europe/Tirane")[0]).toBe("Europe/Tirane");
    expect(zoneChoices("Not/AZone")).not.toContain("Not/AZone");
  });
  it("labels offsets and cities", () => {
    expect(zoneOffset("Europe/Tirane", new Date("2026-12-16T12:00:00Z"))).toBe("GMT+1");
    expect(zoneOffset("Europe/Tirane", new Date("2026-07-16T12:00:00Z"))).toBe("GMT+2");
    expect(zoneCity("America/New_York")).toBe("New York");
  });
});

describe("export", () => {
  it("writes plain decimals from minor units", () => {
    expect(decimal(money(109_900, "ALL"))).toBe("1099.00");
    expect(decimal(money(-5, "EUR"))).toBe("-0.05");
  });
  it("quotes cells and defuses formulas", () => {
    expect(csvCell("Rent")).toBe("Rent");
    expect(csvCell('Say "hi", ok')).toBe('"Say ""hi"", ok"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("-1+2")).toBe("'-1+2");
    expect(csvCell(12)).toBe("12");
  });
  it("lists past entries newest first with labels resolved", () => {
    const l = demoLedger(new Date(2026, 11, 16));
    const rows = exportRows(l, (k) => `<${k}>`);
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.every((r) => r.date <= l.today)).toBe(true);
    expect(rows.map((r) => r.date)).toEqual([...rows.map((r) => r.date)].sort().reverse());
    const rent = rows.find((r) => r.description === "<demo.flow.rent>");
    expect(rent).toMatchObject({ type: "expense", amount: "-38000.00", currency: "ALL" });
    expect(rows.some((r) => r.type === "balance")).toBe(true);
  });
  it("builds a CSV with a header and BOM, and JSON with integer amounts", () => {
    const l = demoLedger(new Date(2026, 11, 16));
    const csv = toCsv(
      exportRows(l, (k) => k),
      ["Date", "Type", "Description", "Amount", "Currency"],
    );
    expect(csv.startsWith("\ufeffDate,Type,Description,Amount,Currency\r\n")).toBe(true);
    const json = JSON.parse(toJson(l, (k) => k.toUpperCase(), "2026-12-16T10:00:00Z"));
    expect(json.version).toBe(1);
    expect(json.accounts[0].name).toBe("DEMO.ACC.CURRENT");
    expect(Number.isInteger(json.accounts[0].balance.minor)).toBe(true);
  });
});

describe("clearLocalData", () => {
  it("removes only this app's keys", () => {
    const data = new Map([
      ["pfc.lang", "sq"],
      ["pfc.theme", "dark"],
      ["other", "x"],
    ]);
    const storage = {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      removeItem: (k: string) => void data.delete(k),
    };
    expect(clearLocalData(storage)).toBe(2);
    expect([...data.keys()]).toEqual(["other"]);
  });
});
