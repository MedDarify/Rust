import { defineConfig } from 'vitest/config';

const reporters = process.env.CI ? ['default', ['junit', { outputFile: 'reports/api.xml', suiteName: 'API' }] as const] : ['default'];
/** Each file starts its own server on its own empty database. Needs "npm run build" first. */
export default defineConfig({ test: { include: ['test/**/*.api.ts'], reporters: reporters as never, testTimeout: 20_000, hookTimeout: 60_000 } });
