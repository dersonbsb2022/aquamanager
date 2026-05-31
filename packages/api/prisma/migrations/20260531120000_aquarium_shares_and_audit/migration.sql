-- CreateEnum
CREATE TYPE "AquariumShareRole" AS ENUM ('VIEW', 'EDIT');

-- CreateEnum
CREATE TYPE "AquariumActivityAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateTable
CREATE TABLE "aquarium_shares" (
    "id" TEXT NOT NULL,
    "aquarium_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "AquariumShareRole" NOT NULL,
    "invited_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aquarium_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aquarium_activity_logs" (
    "id" TEXT NOT NULL,
    "aquarium_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "action" "AquariumActivityAction" NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aquarium_activity_logs_pkey" PRIMARY KEY ("id")
);

-- AlterTable aquarium_notes
ALTER TABLE "aquarium_notes" ADD COLUMN "created_by_user_id" TEXT;
ALTER TABLE "aquarium_notes" ADD COLUMN "updated_by_user_id" TEXT;
ALTER TABLE "aquarium_notes" ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable animals
ALTER TABLE "animals" ADD COLUMN "created_by_user_id" TEXT;
ALTER TABLE "animals" ADD COLUMN "updated_by_user_id" TEXT;

-- AlterTable water_tests
ALTER TABLE "water_tests" ADD COLUMN "created_by_user_id" TEXT;

-- AlterTable water_changes
ALTER TABLE "water_changes" ADD COLUMN "created_by_user_id" TEXT;

-- AlterTable equipments
ALTER TABLE "equipments" ADD COLUMN "created_by_user_id" TEXT;
ALTER TABLE "equipments" ADD COLUMN "updated_by_user_id" TEXT;

-- AlterTable dosings
ALTER TABLE "dosings" ADD COLUMN "created_by_user_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "aquarium_shares_aquarium_id_user_id_key" ON "aquarium_shares"("aquarium_id", "user_id");

-- CreateIndex
CREATE INDEX "aquarium_activity_logs_aquarium_id_created_at_idx" ON "aquarium_activity_logs"("aquarium_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "aquarium_shares" ADD CONSTRAINT "aquarium_shares_aquarium_id_fkey" FOREIGN KEY ("aquarium_id") REFERENCES "aquariums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aquarium_shares" ADD CONSTRAINT "aquarium_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aquarium_shares" ADD CONSTRAINT "aquarium_shares_invited_by_user_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aquarium_activity_logs" ADD CONSTRAINT "aquarium_activity_logs_aquarium_id_fkey" FOREIGN KEY ("aquarium_id") REFERENCES "aquariums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aquarium_activity_logs" ADD CONSTRAINT "aquarium_activity_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey audit columns
ALTER TABLE "aquarium_notes" ADD CONSTRAINT "aquarium_notes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "aquarium_notes" ADD CONSTRAINT "aquarium_notes_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "animals" ADD CONSTRAINT "animals_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "animals" ADD CONSTRAINT "animals_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "water_tests" ADD CONSTRAINT "water_tests_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "water_changes" ADD CONSTRAINT "water_changes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "equipments" ADD CONSTRAINT "equipments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "equipments" ADD CONSTRAINT "equipments_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "dosings" ADD CONSTRAINT "dosings_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
