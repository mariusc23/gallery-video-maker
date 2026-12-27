import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // A package that Vite finds during a run is bundled again, with a second
  // copy of React.
  optimizeDeps: {
    entries: ["src/**/*.browser.test.{ts,tsx}"],
    // Only a worker imports it, and Vite does not scan workers.
    include: ["libheif-js/libheif-wasm/libheif-bundle.mjs"],
  },
  plugins: [react()],
  resolve: {
    alias: { "@": `${import.meta.dirname}/src` },
  },
  test: {
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright(),
      screenshotFailures: false,
      viewport: { height: 900, width: 1280 },
    },
    include: ["src/**/*.browser.test.{ts,tsx}"],
  },
});
