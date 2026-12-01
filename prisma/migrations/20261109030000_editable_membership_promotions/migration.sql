ALTER TABLE "MembershipPromotion"
  ADD COLUMN "trialDays" INTEGER NOT NULL DEFAULT 90,
  ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MembershipPromotion" ADD CONSTRAINT "MembershipPromotion_trialDays_check" CHECK ("trialDays" BETWEEN 1 AND 730);
