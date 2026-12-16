import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The server-only guard throws outside React's server build; tests run server code directly.
      "server-only": fileURLToPath(new URL("./src/server/test-empty.ts", import.meta.url)),
    },
  },
});
