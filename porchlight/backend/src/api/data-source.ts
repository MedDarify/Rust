import { DataSource, type DataSourceOptions } from 'typeorm';
import { SnakeNames } from '../shared/names.js';
import * as entities from './entities/index.js';
import { migrations } from './migrations/index.js';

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
