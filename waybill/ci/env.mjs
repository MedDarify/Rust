// Writes .env from .env.example with fresh secrets. Never touches a .env that exists.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../.env', import.meta.url);
if (existsSync(file)) {
  console.log('.env exists already. Nothing was changed.');
} else {
  const secret = () => randomBytes(18).toString('base64url');
  // SonarQube wants 12 characters with a big and a small letter, a digit and a sign.
  const text = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
    .replace(/^(\w+)=change-me$/gm, (_, key) => `${key}=${key === 'SONAR_PASSWORD' ? `${secret()}aA1!` : secret()}`);
  writeFileSync(file, text, { mode: 0o600 });
  console.log('Wrote .env. The passwords for RabbitMQ, Jenkins and SonarQube are in it.');
}
