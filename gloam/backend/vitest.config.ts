import { defineConfig } from 'vitest/config';

// Jenkins reads the results from reports/.
const reporters = process.env.CI ? ['default', ['junit', { outputFile: 'reports/unit.xml', suiteName: 'back end' }] as const] : ['default'];
export default defineConfig({ test: { include: ['src/**/*.spec.ts'], reporters: reporters as never } });
