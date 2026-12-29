import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // e2e/ is Playwright's own suite (a different test runner, its own
    // config/lifecycle) -- without this, vitest's default include glob
    // picks up *.spec.ts there too and fails on Playwright's test.describe.
    exclude: ["**/node_modules/**", "e2e/**"],
  },
  build: {
    // Route-level code splitting (Phase 26 spec section 67) happens via
    // React.lazy() in app/router; this keeps vendor chunks separate from
    // app code so a route change doesn't re-fetch React/Query/etc.
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes("node_modules")) {
            if (id.includes("react-dom") || id.includes("/react/") || id.includes("react-router")) return "vendor-react";
            if (id.includes("@tanstack")) return "vendor-query";
            if (id.includes("recharts")) return "vendor-charts";
          }
          return undefined;
        },
      },
    },
  },
});
