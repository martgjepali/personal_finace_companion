import type { Metadata } from "next";
import { WaitingView } from "@/components/auth/waiting-view";

export const metadata: Metadata = { title: "Waiting for approval · Personal Finance Companion" };

export default function WaitingPage() {
  return <WaitingView />;
}
