import { MigrationInterface, QueryRunner } from "typeorm";

export class Start1798296110456 implements MigrationInterface {
    name = 'Start1798296110456'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "outbox" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "seq" BIGSERIAL NOT NULL, "topic" text NOT NULL, "payload" jsonb NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "next_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "tries" integer NOT NULL DEFAULT '0', "sent_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_340ab539f309f03bdaa14aa7649" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2ecda48cc42246b8797a57f986" ON "outbox"  ("next_at") WHERE sent_at IS NULL`);
        await queryRunner.query(`CREATE TABLE "suggestion" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "key" text NOT NULL, "agent" text NOT NULL, "title" text NOT NULL, "reason" text NOT NULL, "effect" text NOT NULL, "facts" jsonb NOT NULL, "action" jsonb NOT NULL, "target" text NOT NULL, "amount" bigint, "status" text NOT NULL DEFAULT 'PENDING', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "decided_at" TIMESTAMP WITH TIME ZONE, "decided_by" text, "note" text, "automatic" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_aa072a020434ddd7104de98eebb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a9275f5f90301067713f986363" ON "suggestion"  ("key") `);
        await queryRunner.query(`CREATE INDEX "IDX_c7e435606ceb020bca1a1342f6" ON "suggestion"  ("status") `);
        await queryRunner.query(`CREATE TABLE "agent" ("kind" text NOT NULL, "enabled" boolean NOT NULL DEFAULT true, "automatic" boolean NOT NULL DEFAULT false, "limit" bigint NOT NULL DEFAULT '0', "last_look" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_e9993df46f38f75a5af416b8dce" PRIMARY KEY ("kind"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "agent"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c7e435606ceb020bca1a1342f6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a9275f5f90301067713f986363"`);
        await queryRunner.query(`DROP TABLE "suggestion"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2ecda48cc42246b8797a57f986"`);
        await queryRunner.query(`DROP TABLE "outbox"`);
    }

}
