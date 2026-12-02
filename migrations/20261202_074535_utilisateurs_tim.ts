import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "tim_users_import" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"company_map" jsonb,
  	"profile_map" jsonb,
  	"last_import_at" timestamp(3) with time zone,
  	"last_summary" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "client_contacts" ADD COLUMN "tim_inactive" boolean DEFAULT false;
  ALTER TABLE "client_contacts" ADD COLUMN "tim_user_id" numeric;
  CREATE INDEX "client_contacts_tim_inactive_idx" ON "client_contacts" USING btree ("tim_inactive");
  CREATE INDEX "client_contacts_tim_user_id_idx" ON "client_contacts" USING btree ("tim_user_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "tim_users_import" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "tim_users_import" CASCADE;
  DROP INDEX "client_contacts_tim_inactive_idx";
  DROP INDEX "client_contacts_tim_user_id_idx";
  ALTER TABLE "client_contacts" DROP COLUMN "tim_inactive";
  ALTER TABLE "client_contacts" DROP COLUMN "tim_user_id";`)
}
