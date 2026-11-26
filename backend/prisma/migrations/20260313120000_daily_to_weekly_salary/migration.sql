-- Rename daily_salary to weekly_salary and convert values (weekly = daily * 6)
ALTER TABLE "workers" RENAME COLUMN "daily_salary" TO "weekly_salary";

-- Convert stored daily rates to weekly: weekly_salary = previous_value * 6
UPDATE "workers" SET "weekly_salary" = "weekly_salary" * 6;
