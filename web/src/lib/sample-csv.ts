// A small bank-style export for trying the importer: semicolons, day-first dates,
// European number format. A few rows repeat what the demo ledger already has.
import { addMonths } from "./payoff";
import { addDays } from "./recurrence";

const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

export function sampleCsv(today: string): string {
  const month = today.slice(0, 7);
  const last = addMonths(month, -1);
  const rows: [string, string, string][] = [
    [`${last}-28`, "SALARY DECEMBER PAYROLL", "112.000,00"],
    [`${month}-01`, "RENT TRANSFER", "-38.000,00"],
    [addDays(today, -9), "Corner bakery", "-450,00"],
    [addDays(today, -8), "Pharmacy", "-1.280,00"],
    [addDays(today, -6), "Coffee", "-180,00"],
    [addDays(today, -6), "Coffee", "-180,00"],
    [addDays(today, -5), "Taxi to airport", "-1.500,00"],
    [addDays(today, -4), "Refund, online order", "2.300,00"],
    ["31.02.2026", "Card payment", "-900,00"],
    [addDays(today, -2), "Bookshop", "-2.150,00"],
    [addDays(today, -1), "Market \"Tirana\"", "-3.640,00"],
  ];
  const cell = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = rows.map(([d, desc, amt]) => [/^\d{4}-/.test(d) ? dmy(d) : d, desc, amt].map(cell).join(";"));
  return ["Data;Përshkrimi;Shuma", ...lines].join("\r\n");
}
