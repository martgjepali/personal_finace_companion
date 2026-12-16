import type { Metadata } from "next";
import { ExpensesView } from "@/components/expenses/expenses-view";

export const metadata: Metadata = { title: "Expenses · Personal Finance Companion" };

export default function ExpensesPage() {
  return <ExpensesView />;
}
