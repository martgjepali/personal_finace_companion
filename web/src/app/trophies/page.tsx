import type { Metadata } from "next";
import { TrophyRoom } from "@/components/trophies/trophy-room";

export const metadata: Metadata = { title: "Trophy Room · Personal Finance Companion" };

export default function TrophiesPage() {
  return <TrophyRoom />;
}
