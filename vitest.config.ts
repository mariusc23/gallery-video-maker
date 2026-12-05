import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": `${import.meta.dirname}/src` },
  },
  test: {
    environment: "node",
    exclude: [...configDefaults.exclude, "**/*.browser.test.*"],
    setupFiles: ["./src/test/setup.ts"],
  },
});
