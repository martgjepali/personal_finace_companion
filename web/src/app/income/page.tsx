import type { Metadata } from "next";
import { IncomeView } from "@/components/income/income-view";

export const metadata: Metadata = { title: "Income · Personal Finance Companion" };

export default function IncomePage() {
  return <IncomeView />;
}
