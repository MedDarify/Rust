// Writes .env from .env.example with fresh secrets. Never touches a .env that exists.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../.env', import.meta.url);
if (existsSync(file)) {
  console.log('.env exists already. Nothing was changed.');
} else {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const text = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
    .replace(/^(\w+)=change-me$/gm, (_, key) => `${key}=${randomBytes(18).toString('base64url')}`)
    .replace(/^WORKSPACE_TIMEZONE=.*$/m, `WORKSPACE_TIMEZONE=${zone}`);
  writeFileSync(file, text, { mode: 0o600 });
  console.log('Wrote .env. The passwords for the database, the sample workspace and Jenkins are in it.');
}
