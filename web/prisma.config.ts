import { defineConfig, env } from "prisma/config";

// Locally the settings come from .env.local (pulled from Vercel); on Vercel they are already set.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no local file
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations need a direct (unpooled) connection.
  datasource: { url: env("DATABASE_URL_UNPOOLED") },
});
