import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_mass_email_campaigns_status" AS ENUM('envoi', 'terminee', 'suspendue');
  ALTER TABLE "mass_email_campaigns" ADD COLUMN "status" "enum_mass_email_campaigns_status" DEFAULT 'terminee';
  ALTER TABLE "mass_email_campaigns" ADD COLUMN "paused_reason" varchar;
  ALTER TABLE "mass_email_campaigns" ADD COLUMN "message" jsonb;
  ALTER TABLE "mass_email_campaigns" ADD COLUMN "lease_until" timestamp(3) with time zone;
  CREATE INDEX "mass_email_campaigns_status_idx" ON "mass_email_campaigns" USING btree ("status");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "mass_email_campaigns_status_idx";
  ALTER TABLE "mass_email_campaigns" DROP COLUMN "status";
  ALTER TABLE "mass_email_campaigns" DROP COLUMN "paused_reason";
  ALTER TABLE "mass_email_campaigns" DROP COLUMN "message";
  ALTER TABLE "mass_email_campaigns" DROP COLUMN "lease_until";
  DROP TYPE "public"."enum_mass_email_campaigns_status";`)
}
