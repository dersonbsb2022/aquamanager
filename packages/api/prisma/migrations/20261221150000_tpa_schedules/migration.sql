-- CreateEnum
CREATE TYPE "TpaRecurrence" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'CUSTOM');

-- AlterTable
ALTER TABLE "water_changes" ADD COLUMN "schedule_id" TEXT;

-- CreateTable
CREATE TABLE "tpa_schedules" (
    "id" TEXT NOT NULL,
    "aquarium_id" TEXT NOT NULL,
    "volume_liters" DOUBLE PRECISION NOT NULL,
    "percent_volume" DOUBLE PRECISION,
    "used_dechlorinator" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "recurrence" "TpaRecurrence" NOT NULL,
    "interval_days" INTEGER,
    "starts_on" DATE NOT NULL,
    "next_due_on" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tpa_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tpa_schedules_aquarium_id_next_due_on_idx" ON "tpa_schedules"("aquarium_id", "next_due_on");

-- CreateIndex
CREATE INDEX "tpa_schedules_next_due_on_active_idx" ON "tpa_schedules"("next_due_on", "active");

-- AddForeignKey
ALTER TABLE "water_changes" ADD CONSTRAINT "water_changes_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "tpa_schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tpa_schedules" ADD CONSTRAINT "tpa_schedules_aquarium_id_fkey" FOREIGN KEY ("aquarium_id") REFERENCES "aquariums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tpa_schedules" ADD CONSTRAINT "tpa_schedules_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
