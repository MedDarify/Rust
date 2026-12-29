import type { MigrationInterface, QueryRunner } from "typeorm";

export class Init1798548677419 implements MigrationInterface {
    name = 'Init1798548677419'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."person_kind" AS ENUM('NEW', 'CUSTOMER')`);
        await queryRunner.query(`CREATE TYPE "public"."channel" AS ENUM('PHONE', 'CHAT', 'EMAIL', 'TEXT')`);
        await queryRunner.query(`CREATE TABLE "person" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "phone" text, "email" text, "address" text NOT NULL DEFAULT '', "face" jsonb NOT NULL, "kind" "public"."person_kind" NOT NULL DEFAULT 'NEW', "channel" "public"."channel", "want" text NOT NULL DEFAULT '', "facts" jsonb NOT NULL DEFAULT '[]', "asks" jsonb NOT NULL DEFAULT '[]', "step" text NOT NULL DEFAULT '', "step_by" TIMESTAMP WITH TIME ZONE, "waiting_since" TIMESTAMP WITH TIME ZONE, "leave_alone" boolean NOT NULL DEFAULT false, "first_seen" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "last_seen" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5fdaf670315c4b7e70cce85daa3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7e7ce74de888a7b980cbbd7af0" ON "person"  ("waiting_since") `);
        await queryRunner.query(`CREATE TYPE "public"."visit_state" AS ENUM('BOOKED', 'CONFIRMED', 'DONE', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "visit" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "person_id" uuid NOT NULL, "title" text NOT NULL, "place" text NOT NULL DEFAULT '', "start" TIMESTAMP WITH TIME ZONE NOT NULL, "end" TIMESTAMP WITH TIME ZONE NOT NULL, "state" "public"."visit_state" NOT NULL DEFAULT 'BOOKED', "by" text NOT NULL, "reminded_at" TIMESTAMP WITH TIME ZONE, "token" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_5c37df6c247b0247c94f58b0192" UNIQUE ("token"), CONSTRAINT "PK_c9919ef5a07627657c535d8eb88" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7c4253dd48504ee658436a357c" ON "visit"  ("start") `);
        await queryRunner.query(`CREATE TYPE "public"."lead_state" AS ENUM('WAITING', 'SENT', 'OPENED', 'REPLIED', 'SKIPPED')`);
        await queryRunner.query(`CREATE TABLE "lead" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "business" text NOT NULL, "trade" text NOT NULL, "place" text NOT NULL, "email" text NOT NULL, "reason" text NOT NULL, "subject" text NOT NULL, "body" text NOT NULL, "state" "public"."lead_state" NOT NULL DEFAULT 'WAITING', "reply" text NOT NULL DEFAULT '', "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ca96c1888f7dcfccab72b72fffa" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "lookup" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "business" text NOT NULL, "trade" text NOT NULL, "place" text NOT NULL, "page" text NOT NULL, "pages" integer NOT NULL, "seconds" integer NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_833198839cfe88ebbad07e5aca6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."plan_id" AS ENUM('SOLO', 'SHOP', 'BUSY')`);
        await queryRunner.query(`CREATE TABLE "shop" ("id" integer NOT NULL, "name" text NOT NULL, "owner" text NOT NULL, "timezone" text NOT NULL, "phone" text NOT NULL DEFAULT '', "website" text NOT NULL DEFAULT '', "address" text NOT NULL DEFAULT '', "about" text NOT NULL DEFAULT '', "hours" jsonb NOT NULL, "info" jsonb NOT NULL DEFAULT '[]', "rules" jsonb NOT NULL, "alerts" jsonb NOT NULL, "plan" "public"."plan_id" NOT NULL DEFAULT 'SHOP', "paused_at" TIMESTAMP WITH TIME ZONE, "sample" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ad47b7c6121fe31cb4b05438e44" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."role" AS ENUM('OWNER', 'STAFF')`);
        await queryRunner.query(`CREATE TABLE "member" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "email" text NOT NULL, "password_hash" text NOT NULL, "role" "public"."role" NOT NULL DEFAULT 'STAFF', "job" text NOT NULL DEFAULT '', "phone" text NOT NULL DEFAULT '', "face" jsonb NOT NULL, "ring" integer NOT NULL DEFAULT '0', "active" boolean NOT NULL DEFAULT true, "bell_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_4678079964ab375b2b31849456c" UNIQUE ("email"), CONSTRAINT "PK_97cbbe986ce9d14ca5894fdc072" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "session" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "token_hash" text NOT NULL, "user_id" uuid NOT NULL, "device" text NOT NULL DEFAULT '', "last_used" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "UQ_a83507eb0338ac037780e02f2b9" UNIQUE ("token_hash"), CONSTRAINT "PK_f55da76ac1c3ac420f444d2ff11" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "helper" ("id" text NOT NULL, "on" boolean NOT NULL DEFAULT true, "settings" jsonb NOT NULL, CONSTRAINT "PK_82518ce11e4f22afb05ebe509d5" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "notice" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "kind" text NOT NULL, "title" text NOT NULL, "detail" text NOT NULL DEFAULT '', "href" text NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_705062b14410ff1a04998f86d72" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "outbox" ("id" BIGSERIAL NOT NULL, "message_id" text NOT NULL DEFAULT gen_random_uuid(), "topic" text NOT NULL, "key" text NOT NULL, "type" text NOT NULL, "data" jsonb, "trace" jsonb NOT NULL DEFAULT '{}', "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "sent_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_340ab539f309f03bdaa14aa7649" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_d2081e7083464bbdaf6cf04042" ON "outbox"  ("id") WHERE sent_at IS NULL`);
        await queryRunner.query(`CREATE TABLE "seen" ("id" text NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5321464b1252da7ab15fb6be6a1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "activity" ("id" BIGSERIAL NOT NULL, "topic" text NOT NULL, "partition" integer NOT NULL, "offset" text NOT NULL, "key" text NOT NULL, "type" text NOT NULL, "from" text NOT NULL, "data" jsonb, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_24625a1d6b1b089c8ae206fe467" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "talk" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "person_id" uuid, "channel" "public"."channel" NOT NULL, "started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ended_at" TIMESTAMP WITH TIME ZONE, "subject" text NOT NULL DEFAULT '', "short" text NOT NULL DEFAULT '', "outcome" text NOT NULL DEFAULT 'ANSWERED', "marks" jsonb NOT NULL DEFAULT '[]', "memory" jsonb NOT NULL DEFAULT '{}', "rating" integer, "rating_note" text NOT NULL DEFAULT '', "closed" boolean NOT NULL DEFAULT false, "test" boolean NOT NULL DEFAULT false, "ours" boolean NOT NULL DEFAULT false, "taken" boolean NOT NULL DEFAULT false, "asking" uuid, "up_to" bigint NOT NULL DEFAULT '0', "token" text, CONSTRAINT "UQ_56396a453857db2d97136be2fc2" UNIQUE ("token"), CONSTRAINT "PK_645e0089c9f92048125eef3d8eb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b3714c10d6786dc562851547e5" ON "talk"  ("started_at") `);
        await queryRunner.query(`CREATE TABLE "line" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "seq" BIGSERIAL NOT NULL, "talk_id" uuid NOT NULL, "who" text NOT NULL, "text" text NOT NULL, "answer_id" uuid, "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4494e89b0884148f6c0873a864f" PRIMARY KEY ("id", "seq"))`);
        await queryRunner.query(`CREATE INDEX "IDX_bcbb88a335ff3c4fde90378a7c" ON "line"  ("talk_id", "seq") `);
        await queryRunner.query(`CREATE TYPE "public"."answer_state" AS ENUM('WAITING', 'APPROVED', 'REFUSED')`);
        await queryRunner.query(`CREATE TABLE "answer" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "question" text NOT NULL, "text" text NOT NULL, "state" "public"."answer_state" NOT NULL DEFAULT 'WAITING', "source" text NOT NULL DEFAULT '', "quotes" jsonb NOT NULL DEFAULT '[]', "askers" jsonb NOT NULL DEFAULT '[]', "uses" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9232db17b63fb1e94f97e5c224f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "visit" ADD CONSTRAINT "FK_ea9b13a52b676811807311bc7fb" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "session" ADD CONSTRAINT "FK_30e98e8746699fb9af235410aff" FOREIGN KEY ("user_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "talk" ADD CONSTRAINT "FK_0c93f1fa97af9066329ac899cdb" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "line" ADD CONSTRAINT "FK_f4bd3fd72a72f0e8e14f5b2ae78" FOREIGN KEY ("talk_id") REFERENCES "talk"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "line" DROP CONSTRAINT "FK_f4bd3fd72a72f0e8e14f5b2ae78"`);
        await queryRunner.query(`ALTER TABLE "talk" DROP CONSTRAINT "FK_0c93f1fa97af9066329ac899cdb"`);
        await queryRunner.query(`ALTER TABLE "session" DROP CONSTRAINT "FK_30e98e8746699fb9af235410aff"`);
        await queryRunner.query(`ALTER TABLE "visit" DROP CONSTRAINT "FK_ea9b13a52b676811807311bc7fb"`);
        await queryRunner.query(`DROP TABLE "answer"`);
        await queryRunner.query(`DROP TYPE "public"."answer_state"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bcbb88a335ff3c4fde90378a7c"`);
        await queryRunner.query(`DROP TABLE "line"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b3714c10d6786dc562851547e5"`);
        await queryRunner.query(`DROP TABLE "talk"`);
        await queryRunner.query(`DROP TABLE "activity"`);
        await queryRunner.query(`DROP TABLE "seen"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d2081e7083464bbdaf6cf04042"`);
        await queryRunner.query(`DROP TABLE "outbox"`);
        await queryRunner.query(`DROP TABLE "notice"`);
        await queryRunner.query(`DROP TABLE "helper"`);
        await queryRunner.query(`DROP TABLE "session"`);
        await queryRunner.query(`DROP TABLE "member"`);
        await queryRunner.query(`DROP TYPE "public"."role"`);
        await queryRunner.query(`DROP TABLE "shop"`);
        await queryRunner.query(`DROP TYPE "public"."plan_id"`);
        await queryRunner.query(`DROP TABLE "lookup"`);
        await queryRunner.query(`DROP TABLE "lead"`);
        await queryRunner.query(`DROP TYPE "public"."lead_state"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7c4253dd48504ee658436a357c"`);
        await queryRunner.query(`DROP TABLE "visit"`);
        await queryRunner.query(`DROP TYPE "public"."visit_state"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7e7ce74de888a7b980cbbd7af0"`);
        await queryRunner.query(`DROP TABLE "person"`);
        await queryRunner.query(`DROP TYPE "public"."channel"`);
        await queryRunner.query(`DROP TYPE "public"."person_kind"`);
    }

}
