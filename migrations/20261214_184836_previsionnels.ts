import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "forecasts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"notes" varchar,
  	"horizon" numeric DEFAULT 12,
  	"trial_probability" numeric DEFAULT 50,
  	"opening_cash" numeric,
  	"cash_alert" numeric,
  	"reference" boolean DEFAULT false,
  	"lines" jsonb,
  	"prospects" jsonb,
  	"summary" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "forecasts_id" integer;
  CREATE INDEX "forecasts_reference_idx" ON "forecasts" USING btree ("reference");
  CREATE INDEX "forecasts_updated_at_idx" ON "forecasts" USING btree ("updated_at");
  CREATE INDEX "forecasts_created_at_idx" ON "forecasts" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_forecasts_fk" FOREIGN KEY ("forecasts_id") REFERENCES "public"."forecasts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_forecasts_id_idx" ON "payload_locked_documents_rels" USING btree ("forecasts_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "forecasts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "forecasts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_forecasts_fk";
  
  DROP INDEX "payload_locked_documents_rels_forecasts_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "forecasts_id";`)
}
