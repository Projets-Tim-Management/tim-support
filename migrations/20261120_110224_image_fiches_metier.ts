import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "job_sheets" ADD COLUMN "featured_image_url" varchar;
  ALTER TABLE "job_sheets" ADD COLUMN "featured_media_id" numeric;
  ALTER TABLE "job_sheets" ADD COLUMN "image_alt" varchar;
  ALTER TABLE "job_sheets" ADD COLUMN "image_caption" varchar;
  ALTER TABLE "job_sheets" ADD COLUMN "image_mime" varchar;
  ALTER TABLE "job_sheets" ADD COLUMN "image_width" numeric;
  ALTER TABLE "job_sheets" ADD COLUMN "image_bytes" numeric;
  ALTER TABLE "job_sheets" ADD COLUMN "image_file" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "job_sheets" DROP COLUMN "featured_image_url";
  ALTER TABLE "job_sheets" DROP COLUMN "featured_media_id";
  ALTER TABLE "job_sheets" DROP COLUMN "image_alt";
  ALTER TABLE "job_sheets" DROP COLUMN "image_caption";
  ALTER TABLE "job_sheets" DROP COLUMN "image_mime";
  ALTER TABLE "job_sheets" DROP COLUMN "image_width";
  ALTER TABLE "job_sheets" DROP COLUMN "image_bytes";
  ALTER TABLE "job_sheets" DROP COLUMN "image_file";`)
}
