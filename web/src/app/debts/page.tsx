import type { Metadata } from "next";
import { DebtsView } from "@/components/debts/debts-view";

export const metadata: Metadata = { title: "Debts · Personal Finance Companion" };

export default function DebtsPage() {
  return <DebtsView />;
}
