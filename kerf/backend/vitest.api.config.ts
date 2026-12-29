import { defineConfig } from 'vitest/config';

const reporters = process.env.CI ? ['default', ['junit', { outputFile: 'reports/api.xml', suiteName: 'services' }] as const] : ['default'];
/** Each file starts all six services on empty databases of their own. Needs "npm run build" first. */
export default defineConfig({ test: { include: ['test/**/*.api.ts'], reporters: reporters as never, testTimeout: 25_000, hookTimeout: 60_000, maxWorkers: 2 } });
