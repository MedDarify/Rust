import { MigrationInterface, QueryRunner } from "typeorm";

export class Start1798296100924 implements MigrationInterface {
    name = 'Start1798296100924'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "counter" ("name" text NOT NULL, "value" integer NOT NULL, CONSTRAINT "PK_0dbbc0f411f4517f614933da0c3" PRIMARY KEY ("name"))`);
        await queryRunner.query(`CREATE TABLE "outbox" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "seq" BIGSERIAL NOT NULL, "topic" text NOT NULL, "payload" jsonb NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "next_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "tries" integer NOT NULL DEFAULT '0', "sent_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_340ab539f309f03bdaa14aa7649" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2ecda48cc42246b8797a57f986" ON "outbox"  ("next_at") WHERE sent_at IS NULL`);
        await queryRunner.query(`CREATE TABLE "supplier" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "contact" text NOT NULL DEFAULT '', "email" text NOT NULL DEFAULT '', "city" text NOT NULL DEFAULT '', "lead_days" integer NOT NULL DEFAULT '7', CONSTRAINT "UQ_05290e39dd1ef4fbbcfe329f7bd" UNIQUE ("name"), CONSTRAINT "PK_2bc0d2cab6276144d2ff98a2828" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "item" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "sku" text NOT NULL, "name" text NOT NULL, "kind" text NOT NULL, "unit" text NOT NULL DEFAULT 'pcs', "cost" bigint NOT NULL, "on_hand" double precision NOT NULL DEFAULT '0', "reserved" double precision NOT NULL DEFAULT '0', "held" double precision NOT NULL DEFAULT '0', "reorder_at" double precision NOT NULL DEFAULT '0', "reorder_qty" double precision NOT NULL DEFAULT '0', "bin" text NOT NULL DEFAULT '', "supplier_id" uuid, CONSTRAINT "UQ_04b4bcce1bb7609fc226ce8c6c6" UNIQUE ("sku"), CONSTRAINT "PK_d3c0c71f23e7adcf952a1d13423" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "bom_line" ("product_id" uuid NOT NULL, "item_id" uuid NOT NULL, "qty" double precision NOT NULL, CONSTRAINT "PK_89a3a21e516060124952ed7aace" PRIMARY KEY ("product_id", "item_id"))`);
        await queryRunner.query(`CREATE TABLE "lot" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" text NOT NULL, "item_id" uuid NOT NULL, "qty" double precision NOT NULL, "received" double precision NOT NULL, "received_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" text NOT NULL DEFAULT 'OK', "source" text NOT NULL, CONSTRAINT "PK_2ba293e2165c7b93cd766c8ac9b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_752efc4491a52f5a0b2edcbdc6" ON "lot"  ("item_id") `);
        await queryRunner.query(`CREATE TABLE "movement" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "at" TIMESTAMP WITH TIME ZONE NOT NULL, "item_id" uuid NOT NULL, "kind" text NOT NULL, "qty" double precision NOT NULL, "balance" double precision NOT NULL, "cost" bigint NOT NULL, "ref" text NOT NULL, "actor" text NOT NULL, CONSTRAINT "PK_079f005d01ebda984e75c2d67ee" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_9a869293b2a71de5670177aaf6" ON "movement"  ("at") `);
        await queryRunner.query(`CREATE INDEX "IDX_e13aadab02f498bf798f7855ce" ON "movement"  ("item_id", "at") `);
        await queryRunner.query(`CREATE INDEX "IDX_ac85e6bffda763bb871442b053" ON "movement"  ("ref", "kind") `);
        await queryRunner.query(`CREATE TABLE "reservation" ("ref" text NOT NULL, "item_id" uuid NOT NULL, "qty" double precision NOT NULL, CONSTRAINT "PK_d30ba6d080ca991effd2b2a897f" PRIMARY KEY ("ref", "item_id"))`);
        await queryRunner.query(`CREATE TABLE "purchase_order" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "supplier_id" uuid NOT NULL, "status" text NOT NULL DEFAULT 'DRAFT', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expected" date NOT NULL, "received_at" TIMESTAMP WITH TIME ZONE, "created_by" text NOT NULL, "key" text, CONSTRAINT "UQ_f479705eb85b6fea4103cb25b3e" UNIQUE ("number"), CONSTRAINT "UQ_346a0d16ec2f394f2c8b6da5161" UNIQUE ("key"), CONSTRAINT "PK_ad3e1c7b862f4043b103a6c8c60" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_3dacab5c4a43cecc0e48f5edb1" ON "purchase_order"  ("supplier_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_c9cdb0a71bfc9c896a32e86de1" ON "purchase_order"  ("status") `);
        await queryRunner.query(`CREATE TABLE "purchase_line" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "purchase_order_id" uuid NOT NULL, "item_id" uuid NOT NULL, "qty" double precision NOT NULL, "received" double precision NOT NULL DEFAULT '0', "price" bigint NOT NULL, CONSTRAINT "PK_965aadeec5e87dcdbda24186c05" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_3996fd38cdf37bb99b23fdf0d4" ON "purchase_line"  ("purchase_order_id") `);
        await queryRunner.query(`ALTER TABLE "item" ADD CONSTRAINT "FK_87edc67258dd99694d99e2b57bb" FOREIGN KEY ("supplier_id") REFERENCES "supplier"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bom_line" ADD CONSTRAINT "FK_d01c743826c8e1850ead63467c9" FOREIGN KEY ("product_id") REFERENCES "item"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bom_line" ADD CONSTRAINT "FK_b32416e469d5cbec5ac5b0625f0" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "lot" ADD CONSTRAINT "FK_752efc4491a52f5a0b2edcbdc67" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "movement" ADD CONSTRAINT "FK_62edf936b84c93f0d609be07d6f" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "purchase_order" ADD CONSTRAINT "FK_3dacab5c4a43cecc0e48f5edb12" FOREIGN KEY ("supplier_id") REFERENCES "supplier"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "purchase_line" ADD CONSTRAINT "FK_3996fd38cdf37bb99b23fdf0d44" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "purchase_line" ADD CONSTRAINT "FK_3f193d6f0c52c01fae98e01e9fe" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "purchase_line" DROP CONSTRAINT "FK_3f193d6f0c52c01fae98e01e9fe"`);
        await queryRunner.query(`ALTER TABLE "purchase_line" DROP CONSTRAINT "FK_3996fd38cdf37bb99b23fdf0d44"`);
        await queryRunner.query(`ALTER TABLE "purchase_order" DROP CONSTRAINT "FK_3dacab5c4a43cecc0e48f5edb12"`);
        await queryRunner.query(`ALTER TABLE "movement" DROP CONSTRAINT "FK_62edf936b84c93f0d609be07d6f"`);
        await queryRunner.query(`ALTER TABLE "lot" DROP CONSTRAINT "FK_752efc4491a52f5a0b2edcbdc67"`);
        await queryRunner.query(`ALTER TABLE "bom_line" DROP CONSTRAINT "FK_b32416e469d5cbec5ac5b0625f0"`);
        await queryRunner.query(`ALTER TABLE "bom_line" DROP CONSTRAINT "FK_d01c743826c8e1850ead63467c9"`);
        await queryRunner.query(`ALTER TABLE "item" DROP CONSTRAINT "FK_87edc67258dd99694d99e2b57bb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3996fd38cdf37bb99b23fdf0d4"`);
        await queryRunner.query(`DROP TABLE "purchase_line"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c9cdb0a71bfc9c896a32e86de1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3dacab5c4a43cecc0e48f5edb1"`);
        await queryRunner.query(`DROP TABLE "purchase_order"`);
        await queryRunner.query(`DROP TABLE "reservation"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ac85e6bffda763bb871442b053"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e13aadab02f498bf798f7855ce"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9a869293b2a71de5670177aaf6"`);
        await queryRunner.query(`DROP TABLE "movement"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_752efc4491a52f5a0b2edcbdc6"`);
        await queryRunner.query(`DROP TABLE "lot"`);
        await queryRunner.query(`DROP TABLE "bom_line"`);
        await queryRunner.query(`DROP TABLE "item"`);
        await queryRunner.query(`DROP TABLE "supplier"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2ecda48cc42246b8797a57f986"`);
        await queryRunner.query(`DROP TABLE "outbox"`);
        await queryRunner.query(`DROP TABLE "counter"`);
    }

}
