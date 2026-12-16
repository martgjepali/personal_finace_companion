import type { Metadata } from "next";
import { SettingsView } from "@/components/settings/settings-view";

export const metadata: Metadata = { title: "Settings · Personal Finance Companion" };

export default function SettingsPage() {
  return <SettingsView />;
}
