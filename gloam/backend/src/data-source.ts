import { DataSource, DefaultNamingStrategy, type DataSourceOptions } from 'typeorm';
import * as entities from './entities/index.js';
import { migrations } from './migrations/index.js';

const snake = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
/** startedAt in the code is started_at in the database, so SQL needs no quotes. */
class SnakeNames extends DefaultNamingStrategy {
  columnName(property: string, custom: string | undefined, prefixes: string[]) {
    return snake([...prefixes, custom ?? property].join('_'));
  }
}

export const options = {
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: Object.values(entities).filter((e) => typeof e === 'function'),
  migrations,
  migrationsRun: true,
  namingStrategy: new SnakeNames(),
  uuidExtension: 'pgcrypto',
  extra: { max: 15 },
} satisfies DataSourceOptions;

/** For the command line: npm run migration:generate */
export default new DataSource({ ...options, migrationsRun: false });
