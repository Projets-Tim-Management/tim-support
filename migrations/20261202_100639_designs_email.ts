import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_media_email_usage" AS ENUM('email', 'style');
  CREATE TABLE "email_designs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"subject" varchar,
  	"preheader" varchar,
  	"design" jsonb NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "media" ADD COLUMN "email_usage" "enum_media_email_usage";
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "email_designs_id" integer;
  CREATE INDEX "email_designs_updated_at_idx" ON "email_designs" USING btree ("updated_at");
  CREATE INDEX "email_designs_created_at_idx" ON "email_designs" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_email_designs_fk" FOREIGN KEY ("email_designs_id") REFERENCES "public"."email_designs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "media_email_usage_idx" ON "media" USING btree ("email_usage");
  CREATE INDEX "payload_locked_documents_rels_email_designs_id_idx" ON "payload_locked_documents_rels" USING btree ("email_designs_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "email_designs" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "email_designs" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_email_designs_fk";
  
  DROP INDEX "media_email_usage_idx";
  DROP INDEX "payload_locked_documents_rels_email_designs_id_idx";
  ALTER TABLE "media" DROP COLUMN "email_usage";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "email_designs_id";
  DROP TYPE "public"."enum_media_email_usage";`)
}
