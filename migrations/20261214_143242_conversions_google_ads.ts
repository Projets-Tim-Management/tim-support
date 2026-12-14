import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_google_ads_conversions_step" AS ENUM('qualified', 'won');
  CREATE TYPE "public"."enum_google_ads_conversions_status" AS ENUM('envoye', 'ignore');
  CREATE TABLE "google_ads_conversions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"submission_id" integer NOT NULL,
  	"step" "enum_google_ads_conversions_step" NOT NULL,
  	"transaction_id" varchar NOT NULL,
  	"conversion_action_id" varchar,
  	"event_at" timestamp(3) with time zone,
  	"value" numeric,
  	"consent" boolean,
  	"status" "enum_google_ads_conversions_status" NOT NULL,
  	"detail" varchar,
  	"sent_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "google_ads_conversions_id" integer;
  ALTER TABLE "google_ads_conversions" ADD CONSTRAINT "google_ads_conversions_submission_id_form_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "google_ads_conversions_submission_idx" ON "google_ads_conversions" USING btree ("submission_id");
  CREATE INDEX "google_ads_conversions_step_idx" ON "google_ads_conversions" USING btree ("step");
  CREATE INDEX "google_ads_conversions_sent_at_idx" ON "google_ads_conversions" USING btree ("sent_at");
  CREATE INDEX "google_ads_conversions_updated_at_idx" ON "google_ads_conversions" USING btree ("updated_at");
  CREATE INDEX "google_ads_conversions_created_at_idx" ON "google_ads_conversions" USING btree ("created_at");
  CREATE UNIQUE INDEX "submission_step_idx" ON "google_ads_conversions" USING btree ("submission_id","step");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_google_ads_conversions_fk" FOREIGN KEY ("google_ads_conversions_id") REFERENCES "public"."google_ads_conversions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_google_ads_conversions_id_idx" ON "payload_locked_documents_rels" USING btree ("google_ads_conversions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "google_ads_conversions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "google_ads_conversions" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_google_ads_conversions_fk";
  
  DROP INDEX "payload_locked_documents_rels_google_ads_conversions_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "google_ads_conversions_id";
  DROP TYPE "public"."enum_google_ads_conversions_step";
  DROP TYPE "public"."enum_google_ads_conversions_status";`)
}
