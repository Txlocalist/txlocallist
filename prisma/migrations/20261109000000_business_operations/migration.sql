ALTER TABLE "Business"
  ALTER COLUMN "address" SET DEFAULT '',
  ALTER COLUMN "zipCode" SET DEFAULT '',
  ADD COLUMN "operationType" TEXT,
  ADD COLUMN "calendarUrl" TEXT,
  ADD COLUMN "appointmentContact" TEXT,
  ADD COLUMN "additionalCommunities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "additionalCommunitySlugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Business" ADD CONSTRAINT "Business_operationType_check"
  CHECK ("operationType" IS NULL OR "operationType" IN ('ONLINE', 'ONLINE_AND_MARKETS', 'APPOINTMENT', 'PHYSICAL'));

CREATE INDEX "Business_additionalCommunitySlugs_idx" ON "Business" USING GIN ("additionalCommunitySlugs");
