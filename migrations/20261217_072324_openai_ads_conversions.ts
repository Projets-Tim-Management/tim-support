import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_openai_ads_conversions_status" AS ENUM('envoye', 'ignore');
  CREATE TABLE "openai_ads_conversions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"submission_id" integer NOT NULL,
  	"event_id" varchar,
  	"event_at" timestamp(3) with time zone,
  	"with_oppref" boolean,
  	"status" "enum_openai_ads_conversions_status" NOT NULL,
  	"detail" varchar,
  	"sent_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "openai_ads_conversions_id" integer;
  ALTER TABLE "openai_ads_conversions" ADD CONSTRAINT "openai_ads_conversions_submission_id_form_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "openai_ads_conversions_submission_idx" ON "openai_ads_conversions" USING btree ("submission_id");
  CREATE INDEX "openai_ads_conversions_sent_at_idx" ON "openai_ads_conversions" USING btree ("sent_at");
  CREATE INDEX "openai_ads_conversions_updated_at_idx" ON "openai_ads_conversions" USING btree ("updated_at");
  CREATE INDEX "openai_ads_conversions_created_at_idx" ON "openai_ads_conversions" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_openai_ads_conversions_fk" FOREIGN KEY ("openai_ads_conversions_id") REFERENCES "public"."openai_ads_conversions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_openai_ads_conversions_id_idx" ON "payload_locked_documents_rels" USING btree ("openai_ads_conversions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "openai_ads_conversions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "openai_ads_conversions" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_openai_ads_conversions_fk";
  
  DROP INDEX "payload_locked_documents_rels_openai_ads_conversions_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "openai_ads_conversions_id";
  DROP TYPE "public"."enum_openai_ads_conversions_status";`)
}
