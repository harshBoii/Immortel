-- Widget answers are refreshed after a week (was a day). Sites still on the old default move to the new one.
ALTER TABLE "ask_ai_sites" ALTER COLUMN "cacheHours" SET DEFAULT 168;
UPDATE "ask_ai_sites" SET "cacheHours" = 168 WHERE "cacheHours" = 24;
