import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Results1798500000002 implements MigrationInterface {
  name = 'Results1798500000002';
  async up(q: QueryRunner) {
    // One number per day, hour and kind. Adding them up is quick, however many conversations there were.
    await q.query('CREATE TABLE results.tally (day date NOT NULL, hour int NOT NULL, what text NOT NULL, n int NOT NULL, PRIMARY KEY (day, hour, what))');
    await q.query('CREATE TABLE results.question (day date NOT NULL, answer_id uuid NOT NULL, question text NOT NULL, n int NOT NULL, PRIMARY KEY (day, answer_id))');
    // The messages that were counted. Kafka can bring one twice, and it must not count twice.
    await q.query('CREATE TABLE results.counted (id text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE results.tally, results.question, results.counted');
  }
}
