CREATE TABLE "MembershipPromotion" (
  "code" TEXT PRIMARY KEY,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "MembershipPromotionRedemption" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "code" TEXT NOT NULL REFERENCES "MembershipPromotion"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  "stripeSubscriptionId" TEXT NOT NULL UNIQUE,
  "stripeSessionId" TEXT UNIQUE,
  "trialEnd" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "MembershipPromotion" ("code", "enabled") VALUES ('LOCAL90', false);
