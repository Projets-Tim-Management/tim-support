import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_sequences_messages_scene" AS ENUM('planning', 'pointage', 'stock', 'messagerie', 'feuilles-heures', 'suivi-chantier', 'engins', 'documents', 'rentabilite');
  ALTER TYPE "public"."enum_sequences_messages_style" ADD VALUE 'scene' BEFORE 'standard';
  ALTER TABLE "sequences_messages" ADD COLUMN "scene" "enum_sequences_messages_scene";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sequences_messages" ALTER COLUMN "style" SET DATA TYPE text;
  ALTER TABLE "sequences_messages" ALTER COLUMN "style" SET DEFAULT 'marketing'::text;
  DROP TYPE "public"."enum_sequences_messages_style";
  CREATE TYPE "public"."enum_sequences_messages_style" AS ENUM('marketing', 'standard');
  ALTER TABLE "sequences_messages" ALTER COLUMN "style" SET DEFAULT 'marketing'::"public"."enum_sequences_messages_style";
  ALTER TABLE "sequences_messages" ALTER COLUMN "style" SET DATA TYPE "public"."enum_sequences_messages_style" USING "style"::"public"."enum_sequences_messages_style";
  ALTER TABLE "sequences_messages" DROP COLUMN "scene";
  DROP TYPE "public"."enum_sequences_messages_scene";`)
}
