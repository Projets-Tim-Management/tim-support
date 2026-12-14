import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_dev_statuses_color" ADD VALUE 'sky' BEFORE 'teal';
  ALTER TYPE "public"."enum_dev_statuses_color" ADD VALUE 'cyan' BEFORE 'teal';
  ALTER TYPE "public"."enum_dev_statuses_color" ADD VALUE 'emerald' BEFORE 'indigo';
  ALTER TYPE "public"."enum_dev_statuses_color" ADD VALUE 'jade' BEFORE 'indigo';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "dev_statuses" ALTER COLUMN "color" SET DATA TYPE text;
  ALTER TABLE "dev_statuses" ALTER COLUMN "color" SET DEFAULT 'slate'::text;
  DROP TYPE "public"."enum_dev_statuses_color";
  CREATE TYPE "public"."enum_dev_statuses_color" AS ENUM('slate', 'blue', 'teal', 'indigo', 'purple', 'green', 'amber', 'rose', 'red', 'gray');
  ALTER TABLE "dev_statuses" ALTER COLUMN "color" SET DEFAULT 'slate'::"public"."enum_dev_statuses_color";
  ALTER TABLE "dev_statuses" ALTER COLUMN "color" SET DATA TYPE "public"."enum_dev_statuses_color" USING "color"::"public"."enum_dev_statuses_color";`)
}
