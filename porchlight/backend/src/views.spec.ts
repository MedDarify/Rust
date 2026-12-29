import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** The web app lives next door. In the image of the back end it does not exist. */
const copy = new URL('../../frontend/src/gen/views.ts', import.meta.url);
it.skipIf(!existsSync(copy))('the web app uses the same types', () => {
  expect(readFileSync(copy, 'utf8'), 'Run "npm run types".').toBe(readFileSync(new URL('./views.ts', import.meta.url), 'utf8'));
});
