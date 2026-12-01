import { prisma } from "@/lib/prisma";
import { isBillingMutationFenceEnabled } from "@/lib/runtime-config.mjs";

export const MEMBERSHIP_OFFER_CODE = "LOCAL90";
export const MEMBERSHIP_TRIAL_DAYS = 90;

export function normalizeMembershipOfferCode(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function offerError(message) {
  return Object.assign(new Error(message), { code: "MEMBERSHIP_OFFER_INVALID" });
}

export async function validateMembershipOffer({ offerCode, userId, customerId, stripe }, db = prisma) {
  const code = normalizeMembershipOfferCode(offerCode);
  if (!code) return null;
  if (!isBillingMutationFenceEnabled()) throw offerError("Offer Checkout is temporarily unavailable. Please contact support.");
  const [promotion, redemption, user, legacy] = await Promise.all([
    db.membershipPromotion.findUnique({ where: { code } }),
    db.membershipPromotionRedemption.findUnique({ where: { userId } }),
    db.user.findUnique({ where: { id: userId }, select: { stripeSubscriptionId: true, deletedAt: true, role: true } }),
    db.subscription.findFirst({ where: { business: { ownerId: userId } }, select: { id: true } }),
  ]);
  if (!promotion || promotion.archived) throw offerError("That offer code is not valid.");
  if (!promotion.enabled) throw offerError("That offer is currently disabled.");
  if (!user || user.deletedAt || user.role !== "USER" || redemption || user.stripeSubscriptionId || legacy) {
    throw offerError("Trial offers are available once, before your first subscription.");
  }
  const history = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 1 });
  if (history.data.length) throw offerError("Trial offers are available to first-time subscribers only.");
  const trialDays = promotion.trialDays;
  if (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 730) throw offerError("This offer is temporarily unavailable.");
  return { code, trialDays };
}

// Only call with a subscription retrieved from Stripe or a verified webhook.
export async function recordMembershipOfferRedemption(subscription, db = prisma, sessionId = null) {
  const { ownerId, offerCode, offerTrialDays } = subscription.metadata || {};
  if (!ownerId || !offerCode || subscription.metadata.scope !== "account") return;
  const previous = await db.membershipPromotionRedemption.findUnique({ where: { userId: ownerId } });
  if (previous && previous.stripeSubscriptionId !== subscription.id) throw new Error("This account has already redeemed its membership offer.");
  if (previous) {
    if (sessionId) await db.membershipPromotionRedemption.update({ where: { userId: ownerId }, data: { stripeSessionId: sessionId } });
    return;
  }
  const days = Number(offerTrialDays);
  const promotion = await db.membershipPromotion.findUnique({ where: { code: offerCode } });
  if (!promotion || !Number.isInteger(days) || days < 1 || days > 730 || !subscription.trial_start || !subscription.trial_end
    || subscription.trial_end - subscription.trial_start !== days * 86400) {
    throw new Error("The Stripe offer trial does not match its confirmed terms.");
  }
  // ON CONFLICT DO NOTHING handles simultaneous webhook/return-page sync without
  // aborting the billing transaction or overwriting another subscription's claim.
  await db.membershipPromotionRedemption.createMany({
    data: [{ userId: ownerId, code: offerCode, stripeSubscriptionId: subscription.id, stripeSessionId: sessionId, trialEnd: new Date(subscription.trial_end * 1000) }],
    skipDuplicates: true,
  });
  const saved = await db.membershipPromotionRedemption.findUnique({ where: { userId: ownerId } });
  if (saved?.stripeSubscriptionId !== subscription.id) throw new Error("This account has already redeemed its membership offer.");
  if (sessionId) await db.membershipPromotionRedemption.update({ where: { userId: ownerId }, data: { stripeSessionId: sessionId } });
}
