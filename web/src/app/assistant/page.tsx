import type { Metadata } from "next";
import { AssistantView } from "@/components/assistant/assistant-view";

export const metadata: Metadata = { title: "AI assistant · Personal Finance Companion" };

export default function AssistantPage() {
  return <AssistantView />;
}
