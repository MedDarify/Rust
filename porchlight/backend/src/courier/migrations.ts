import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Courier1798500000001 implements MigrationInterface {
  name = 'Courier1798500000001';
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE courier.job (
      id text PRIMARY KEY, ref text NOT NULL, kind text NOT NULL, person_id text, name text NOT NULL, via text NOT NULL, "to" text NOT NULL,
      subject text NOT NULL DEFAULT '', text text NOT NULL, state text NOT NULL DEFAULT 'WAITING', why text NOT NULL DEFAULT '', due timestamptz NOT NULL, done_at timestamptz)`);
    await q.query(`CREATE INDEX job_due ON courier.job (due) WHERE state = 'WAITING'`);
    await q.query(`CREATE INDEX job_ref ON courier.job (ref)`);
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE courier.job');
  }
}
