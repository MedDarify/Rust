import { MigrationInterface, QueryRunner } from "typeorm";

export class Start1798296100922 implements MigrationInterface {
    name = 'Start1798296100922'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "counter" ("name" text NOT NULL, "value" integer NOT NULL, CONSTRAINT "PK_0dbbc0f411f4517f614933da0c3" PRIMARY KEY ("name"))`);
        await queryRunner.query(`CREATE TABLE "outbox" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "seq" BIGSERIAL NOT NULL, "topic" text NOT NULL, "payload" jsonb NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "next_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "tries" integer NOT NULL DEFAULT '0', "sent_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_340ab539f309f03bdaa14aa7649" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2ecda48cc42246b8797a57f986" ON "outbox"  ("next_at") WHERE sent_at IS NULL`);
        await queryRunner.query(`CREATE TABLE "work_center" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" text NOT NULL, "name" text NOT NULL, "kind" text NOT NULL, "state" text NOT NULL DEFAULT 'IDLE', "state_since" TIMESTAMP WITH TIME ZONE NOT NULL, "state_note" text, "hourly_rate" bigint NOT NULL, "capacity_minutes" integer NOT NULL DEFAULT '1440', "x" double precision NOT NULL, "y" double precision NOT NULL, "position" integer NOT NULL, CONSTRAINT "UQ_f0c45ba1ba8c413d931024db440" UNIQUE ("code"), CONSTRAINT "PK_5715b832a92b7a9fde6955a0caf" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "routing" ("sku" text NOT NULL, "name" text NOT NULL, "steps" jsonb NOT NULL, "measures" jsonb NOT NULL, CONSTRAINT "PK_26209984fd5e9b415fe3c3480f8" PRIMARY KEY ("sku"))`);
        await queryRunner.query(`CREATE TABLE "work_order" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "sku" text NOT NULL, "item_name" text NOT NULL, "qty" integer NOT NULL, "good" integer NOT NULL DEFAULT '0', "scrap" integer NOT NULL DEFAULT '0', "status" text NOT NULL DEFAULT 'PLANNED', "priority" text NOT NULL DEFAULT 'NORMAL', "due" date NOT NULL, "customer" text NOT NULL DEFAULT '', "order_id" uuid, "order_number" text, "line_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "started_at" TIMESTAMP WITH TIME ZONE, "finished_at" TIMESTAMP WITH TIME ZONE, "hold_reason" text, "estimate" jsonb NOT NULL, "material" bigint NOT NULL DEFAULT '0', CONSTRAINT "UQ_cfc0c3c12cc31a84d49a7769ad9" UNIQUE ("number"), CONSTRAINT "UQ_e57cea3ec01c8f6919b1ca5493c" UNIQUE ("line_id"), CONSTRAINT "PK_0730e63dd523d397530859cb6d1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_77960ce169a3d8de7739c5e0e8" ON "work_order"  ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_948858a915d99736f42eb91434" ON "work_order"  ("finished_at") `);
        await queryRunner.query(`CREATE TABLE "operation" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "work_order_id" uuid NOT NULL, "seq" integer NOT NULL, "name" text NOT NULL, "center_id" uuid NOT NULL, "status" text NOT NULL DEFAULT 'WAITING', "qty" integer NOT NULL, "good" integer NOT NULL DEFAULT '0', "scrap" integer NOT NULL DEFAULT '0', "setup_minutes" double precision NOT NULL, "run_minutes" double precision NOT NULL, "planned_start" TIMESTAMP WITH TIME ZONE NOT NULL, "planned_end" TIMESTAMP WITH TIME ZONE NOT NULL, "started_at" TIMESTAMP WITH TIME ZONE, "finished_at" TIMESTAMP WITH TIME ZONE, "logged_at" TIMESTAMP WITH TIME ZONE, "operator" text, CONSTRAINT "PK_18556ee6e49c005fc108078f3ab" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_fc279d999f9f010d412a67e8bf" ON "operation"  ("work_order_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_3903da87ab13cc5f8e2e162733" ON "operation"  ("planned_start") `);
        await queryRunner.query(`CREATE INDEX "IDX_13ab3ed40ecad75b2451fac0db" ON "operation"  ("center_id", "status") `);
        await queryRunner.query(`CREATE TABLE "downtime" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "center_id" uuid NOT NULL, "reason" text NOT NULL, "began_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ended_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_1c8d0b35f9520a8ae29d5f61eb8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ebb40b00321326f8d0d29405db" ON "downtime"  ("center_id") `);
        await queryRunner.query(`CREATE TABLE "shift_log" ("day" date NOT NULL, "center_id" uuid NOT NULL, "run" double precision NOT NULL DEFAULT '0', "down" double precision NOT NULL DEFAULT '0', "setup" double precision NOT NULL DEFAULT '0', "ideal" double precision NOT NULL DEFAULT '0', "good" double precision NOT NULL DEFAULT '0', "scrap" double precision NOT NULL DEFAULT '0', CONSTRAINT "PK_32e7f931aeb9d208a19578e9510" PRIMARY KEY ("day", "center_id"))`);
        await queryRunner.query(`CREATE TABLE "inspection" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "work_order_id" uuid NOT NULL, "kind" text NOT NULL, "status" text NOT NULL DEFAULT 'PENDING', "measures" jsonb NOT NULL, "inspector" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "done_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_910958190b3522eb8c4350d20ff" UNIQUE ("number"), CONSTRAINT "PK_1e895c2ae7b7d9d1ec464950013" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7c85725ffd0f65bba9084528da" ON "inspection"  ("work_order_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_fc8d33f56bc9237cc873270b85" ON "inspection"  ("status") `);
        await queryRunner.query(`CREATE TABLE "ncr" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "work_order_id" uuid NOT NULL, "title" text NOT NULL, "detail" text NOT NULL DEFAULT '', "qty" integer NOT NULL, "severity" text NOT NULL, "status" text NOT NULL DEFAULT 'OPEN', "disposition" text, "opened_by" text NOT NULL, "opened_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "closed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_b475202b23affcdb135a33bf62e" UNIQUE ("number"), CONSTRAINT "PK_2942117a47a5a935b8b106e87f6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4851306644073fee29fccd382f" ON "ncr"  ("work_order_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_9c891fdf1df0576dc07d7a565b" ON "ncr"  ("status") `);
        await queryRunner.query(`CREATE TABLE "ticket" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "center_id" uuid NOT NULL, "title" text NOT NULL, "detail" text NOT NULL DEFAULT '', "severity" text NOT NULL, "status" text NOT NULL DEFAULT 'OPEN', "opened_by" text NOT NULL, "opened_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "closed_at" TIMESTAMP WITH TIME ZONE, "key" text, CONSTRAINT "UQ_a8d5171cdff59b4d6fc2c6d092e" UNIQUE ("number"), CONSTRAINT "UQ_58d09f81189e7023343d70592fc" UNIQUE ("key"), CONSTRAINT "PK_d9a0835407701eb86f874474b7c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_89b0129dcb346cd9be42a6bbbf" ON "ticket"  ("status") `);
        await queryRunner.query(`ALTER TABLE "operation" ADD CONSTRAINT "FK_fc279d999f9f010d412a67e8bf8" FOREIGN KEY ("work_order_id") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "operation" ADD CONSTRAINT "FK_35fc56acbe7933fda2c79c51a37" FOREIGN KEY ("center_id") REFERENCES "work_center"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "inspection" ADD CONSTRAINT "FK_7c85725ffd0f65bba9084528da2" FOREIGN KEY ("work_order_id") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ncr" ADD CONSTRAINT "FK_4851306644073fee29fccd382ff" FOREIGN KEY ("work_order_id") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ticket" ADD CONSTRAINT "FK_1e9bb458034a0c97d34473ff818" FOREIGN KEY ("center_id") REFERENCES "work_center"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ticket" DROP CONSTRAINT "FK_1e9bb458034a0c97d34473ff818"`);
        await queryRunner.query(`ALTER TABLE "ncr" DROP CONSTRAINT "FK_4851306644073fee29fccd382ff"`);
        await queryRunner.query(`ALTER TABLE "inspection" DROP CONSTRAINT "FK_7c85725ffd0f65bba9084528da2"`);
        await queryRunner.query(`ALTER TABLE "operation" DROP CONSTRAINT "FK_35fc56acbe7933fda2c79c51a37"`);
        await queryRunner.query(`ALTER TABLE "operation" DROP CONSTRAINT "FK_fc279d999f9f010d412a67e8bf8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_89b0129dcb346cd9be42a6bbbf"`);
        await queryRunner.query(`DROP TABLE "ticket"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9c891fdf1df0576dc07d7a565b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4851306644073fee29fccd382f"`);
        await queryRunner.query(`DROP TABLE "ncr"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fc8d33f56bc9237cc873270b85"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7c85725ffd0f65bba9084528da"`);
        await queryRunner.query(`DROP TABLE "inspection"`);
        await queryRunner.query(`DROP TABLE "shift_log"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ebb40b00321326f8d0d29405db"`);
        await queryRunner.query(`DROP TABLE "downtime"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_13ab3ed40ecad75b2451fac0db"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3903da87ab13cc5f8e2e162733"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fc279d999f9f010d412a67e8bf"`);
        await queryRunner.query(`DROP TABLE "operation"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_948858a915d99736f42eb91434"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_77960ce169a3d8de7739c5e0e8"`);
        await queryRunner.query(`DROP TABLE "work_order"`);
        await queryRunner.query(`DROP TABLE "routing"`);
        await queryRunner.query(`DROP TABLE "work_center"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2ecda48cc42246b8797a57f986"`);
        await queryRunner.query(`DROP TABLE "outbox"`);
        await queryRunner.query(`DROP TABLE "counter"`);
    }

}
