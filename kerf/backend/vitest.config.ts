import { defineConfig } from 'vitest/config';

// Jenkins reads the results from reports/, SonarQube reads the coverage.
const reporters = process.env.CI ? ['default', ['junit', { outputFile: 'reports/unit.xml', suiteName: 'back end' }] as const] : ['default'];
export default defineConfig({ test: { include: ['src/**/*.spec.ts'], reporters: reporters as never, coverage: { provider: 'v8', enabled: !!process.env.CI, reporter: ['lcovonly', 'text-summary'], reportsDirectory: 'coverage/unit', include: ['src/**'], exclude: ['src/gen/**', 'src/**/*.spec.ts', 'src/*/migrations/**'] } } });
