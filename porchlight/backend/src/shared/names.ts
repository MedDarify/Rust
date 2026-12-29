import { DefaultNamingStrategy } from 'typeorm';
import { Client } from 'pg';

const snake = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
/** startedAt in the code is started_at in the database, so SQL needs no quotes. */
export class SnakeNames extends DefaultNamingStrategy {
  columnName(property: string, custom: string | undefined, prefixes: string[]) {
    return snake([...prefixes, custom ?? property].join('_'));
  }
}
/** Each service has a schema of its own, and none looks into the one of another. */
export async function ownSchema(name: 'courier' | 'results') {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. See .env.example.');
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${name}`).catch(() => undefined).finally(() => db.end());
}
