import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Jenkins reads the results from reports/, SonarQube reads the coverage.
const reporters = process.env.CI ? ["default", ["junit", { outputFile: "reports/unit.xml", suiteName: "front end" }] as const] : ["default"];
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], reporters: reporters as never, coverage: { provider: "v8", enabled: !!process.env.CI, reporter: ["lcovonly", "text-summary"], reportsDirectory: "coverage", include: ["src/lib/**"], exclude: ["src/**/*.test.ts"] } },
});
