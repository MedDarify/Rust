import { MigrationInterface, QueryRunner } from "typeorm";

export class Start1798296100923 implements MigrationInterface {
    name = 'Start1798296100923'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "counter" ("name" text NOT NULL, "value" integer NOT NULL, CONSTRAINT "PK_0dbbc0f411f4517f614933da0c3" PRIMARY KEY ("name"))`);
        await queryRunner.query(`CREATE TABLE "outbox" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "seq" BIGSERIAL NOT NULL, "topic" text NOT NULL, "payload" jsonb NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "next_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "tries" integer NOT NULL DEFAULT '0', "sent_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_340ab539f309f03bdaa14aa7649" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2ecda48cc42246b8797a57f986" ON "outbox"  ("next_at") WHERE sent_at IS NULL`);
        await queryRunner.query(`CREATE TABLE "customer" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "contact" text NOT NULL DEFAULT '', "email" text NOT NULL DEFAULT '', "city" text NOT NULL DEFAULT '', "terms" integer NOT NULL DEFAULT '30', CONSTRAINT "UQ_ac1455877a69957f7466d5dc78e" UNIQUE ("name"), CONSTRAINT "PK_a7a13f4cacb744524e44dfdad32" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "product" ("sku" text NOT NULL, "name" text NOT NULL, "price" bigint NOT NULL, CONSTRAINT "PK_34f6ca1cd897cc926bdcca1ca39" PRIMARY KEY ("sku"))`);
        await queryRunner.query(`CREATE TABLE "quote" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "customer_id" uuid NOT NULL, "status" text NOT NULL DEFAULT 'DRAFT', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "valid_until" date NOT NULL, "wanted" date NOT NULL, "lines" jsonb NOT NULL, "note" text NOT NULL DEFAULT '', "order_id" uuid, CONSTRAINT "UQ_1d311ec0709425bb0857b389f69" UNIQUE ("number"), CONSTRAINT "PK_b772d4cb09e587c8c72a78d2439" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ea046f9554774e1ccce0da808e" ON "quote"  ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_15ccc5d7733f0abc528549dcba" ON "quote"  ("status") `);
        await queryRunner.query(`CREATE TABLE "sales_order" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "customer_id" uuid NOT NULL, "status" text NOT NULL DEFAULT 'OPEN', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "promised" date NOT NULL, "shipped_at" TIMESTAMP WITH TIME ZONE, "quote_id" uuid, CONSTRAINT "UQ_51ab5c9d08c7e89ffb38e00ee44" UNIQUE ("number"), CONSTRAINT "UQ_753fc422f1e49b497315188d991" UNIQUE ("quote_id"), CONSTRAINT "PK_1631a193003bfc4297c61ba38ba" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_19159556298a9e0b62e2297c55" ON "sales_order"  ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_aca0795b6fb71eda91b0d8bb38" ON "sales_order"  ("status") `);
        await queryRunner.query(`CREATE TABLE "order_line" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "position" integer NOT NULL, "sku" text NOT NULL, "name" text NOT NULL, "qty" integer NOT NULL, "price" bigint NOT NULL, "work_order_id" uuid, "work_order" text, "work_status" text, CONSTRAINT "PK_01a7c973d9f30479647e44f9892" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ed8fae6d7239e9d730219215af" ON "order_line"  ("order_id") `);
        await queryRunner.query(`CREATE TABLE "invoice" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" text NOT NULL, "order_id" uuid NOT NULL, "customer_id" uuid NOT NULL, "issued_at" TIMESTAMP WITH TIME ZONE NOT NULL, "due" date NOT NULL, "amount" bigint NOT NULL, "paid" bigint NOT NULL DEFAULT '0', CONSTRAINT "UQ_60284980bc8b9c624459948f4ac" UNIQUE ("number"), CONSTRAINT "UQ_1e74a9888e5e228184769ba3dfd" UNIQUE ("order_id"), CONSTRAINT "PK_15d25c200d9bcd8a33f698daf18" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2e6c81055e67a7f4791c887b56" ON "invoice"  ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_855c4d42c1f2ba17428adca487" ON "invoice"  ("issued_at") `);
        await queryRunner.query(`CREATE TABLE "payment" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "invoice_id" uuid NOT NULL, "amount" bigint NOT NULL, "method" text NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL, "actor" text NOT NULL, "key" text NOT NULL, CONSTRAINT "UQ_4e7099db0e11ea188c370dc5a99" UNIQUE ("key"), CONSTRAINT "PK_fcaec7df5adf9cac408c686b2ab" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_20cc84d8a2274ae86f551360c1" ON "payment"  ("invoice_id") `);
        await queryRunner.query(`ALTER TABLE "quote" ADD CONSTRAINT "FK_ea046f9554774e1ccce0da808e6" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales_order" ADD CONSTRAINT "FK_19159556298a9e0b62e2297c555" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "order_line" ADD CONSTRAINT "FK_ed8fae6d7239e9d730219215af7" FOREIGN KEY ("order_id") REFERENCES "sales_order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD CONSTRAINT "FK_1e74a9888e5e228184769ba3dfd" FOREIGN KEY ("order_id") REFERENCES "sales_order"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD CONSTRAINT "FK_2e6c81055e67a7f4791c887b56f" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payment" ADD CONSTRAINT "FK_20cc84d8a2274ae86f551360c11" FOREIGN KEY ("invoice_id") REFERENCES "invoice"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "payment" DROP CONSTRAINT "FK_20cc84d8a2274ae86f551360c11"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP CONSTRAINT "FK_2e6c81055e67a7f4791c887b56f"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP CONSTRAINT "FK_1e74a9888e5e228184769ba3dfd"`);
        await queryRunner.query(`ALTER TABLE "order_line" DROP CONSTRAINT "FK_ed8fae6d7239e9d730219215af7"`);
        await queryRunner.query(`ALTER TABLE "sales_order" DROP CONSTRAINT "FK_19159556298a9e0b62e2297c555"`);
        await queryRunner.query(`ALTER TABLE "quote" DROP CONSTRAINT "FK_ea046f9554774e1ccce0da808e6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_20cc84d8a2274ae86f551360c1"`);
        await queryRunner.query(`DROP TABLE "payment"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_855c4d42c1f2ba17428adca487"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2e6c81055e67a7f4791c887b56"`);
        await queryRunner.query(`DROP TABLE "invoice"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ed8fae6d7239e9d730219215af"`);
        await queryRunner.query(`DROP TABLE "order_line"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_aca0795b6fb71eda91b0d8bb38"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_19159556298a9e0b62e2297c55"`);
        await queryRunner.query(`DROP TABLE "sales_order"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_15ccc5d7733f0abc528549dcba"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ea046f9554774e1ccce0da808e"`);
        await queryRunner.query(`DROP TABLE "quote"`);
        await queryRunner.query(`DROP TABLE "product"`);
        await queryRunner.query(`DROP TABLE "customer"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2ecda48cc42246b8797a57f986"`);
        await queryRunner.query(`DROP TABLE "outbox"`);
        await queryRunner.query(`DROP TABLE "counter"`);
    }

}
