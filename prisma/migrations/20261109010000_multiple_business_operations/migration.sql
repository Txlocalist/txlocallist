ALTER TABLE "Business" ADD COLUMN "operationTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "Business" SET "operationTypes" = CASE
  WHEN "operationType" = 'ONLINE_AND_MARKETS' THEN ARRAY['ONLINE', 'MARKETS']
  WHEN "operationType" IS NOT NULL THEN ARRAY["operationType"]
  WHEN "address" <> '' THEN ARRAY['PHYSICAL']
  ELSE ARRAY[]::TEXT[] END;
ALTER TABLE "Business" ADD CONSTRAINT "Business_operationTypes_check"
  CHECK ("operationTypes" <@ ARRAY['ONLINE', 'MARKETS', 'APPOINTMENT', 'PHYSICAL']::TEXT[]);
