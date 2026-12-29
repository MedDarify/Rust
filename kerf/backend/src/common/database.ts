import { type DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import pg from 'pg';
import { Column, DataSource, type DataSourceOptions, DefaultNamingStrategy, type MixedList } from 'typeorm';

// Sums and counts come back from Postgres as text. All of ours fit in a number.
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);

const snake = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
/** startsAt in the code is starts_at in the database, so SQL needs no quotes. */
class SnakeNames extends DefaultNamingStrategy {
  columnName(property: string, custom: string | undefined, prefixes: string[]) {
    return snake([...prefixes, custom ?? property].join('_'));
  }
  joinColumnName(relation: string, column: string) {
    return snake(`${relation}_${column}`);
  }
}

type Classes = Exclude<DataSourceOptions['migrations'], undefined>;
export function databaseOptions(entities: MixedList<Function>, migrations: Classes) {
  return {
    type: 'postgres',
    url: process.env.DATABASE_URL,
    entities: entities as never,
    migrations,
    migrationsRun: true,
    namingStrategy: new SnakeNames(),
    uuidExtension: 'pgcrypto',
    extra: { max: 8 },
  } satisfies DataSourceOptions;
}
type Options = ReturnType<typeof databaseOptions>;
export const database = (options: Options): DynamicModule => TypeOrmModule.forRoot({ ...options, retryAttempts: 8, retryDelay: 1500 });
/** For the command line: npm run migration -- supply */
export const forCli = (options: Options) => new DataSource({ ...options, migrationsRun: false });

const number = { to: (v: number | null) => v, from: (v: string | null) => (v === null ? null : Number(v)) };
/** Money, as whole cents. */
export const Cents = (options: { nullable?: boolean; default?: number } = {}) => Column({ type: 'bigint', transformer: number, ...options });
/** Kilos and meters come in fractions, so amounts of material do too. */
export const Amount = (options: { nullable?: boolean; default?: number } = {}) => Column({ type: 'double precision', ...options });
export const Moment = (options: { nullable?: boolean } = {}) => Column({ type: 'timestamptz', ...options });
/** A calendar day, "2026-12-26". */
export const Day = (options: { nullable?: boolean } = {}) => Column({ type: 'date', ...options });

export const iso = (d: Date) => d.toISOString();
export const isoOr = (d: Date | null) => d?.toISOString() ?? null;
