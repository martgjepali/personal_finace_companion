import type { MetadataRoute } from "next";

/** Lets the app be installed on a phone or computer ("Add to Home Screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Personal Finance Companion",
    short_name: "Finance",
    description: "A clear, icon-first map of your money.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f2ec",
    theme_color: "#f2f2ec",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Add expense", short_name: "Expense", url: "/expenses", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Add income", short_name: "Income", url: "/income", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
