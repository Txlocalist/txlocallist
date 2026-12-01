"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { MEMBERSHIP_OFFER_CODE } from "@/lib/membership-promotions";
import { normalizeMembershipOfferCode } from "@/lib/membership-promotions";

export async function saveMembershipPromotionAction(_previous, formData) {
  await requireAdmin();
  const originalCode = normalizeMembershipOfferCode(formData.get("originalCode"));
  const code = normalizeMembershipOfferCode(formData.get("code"));
  const trialDays = Number(formData.get("trialDays"));
  const enabled = formData.get("enabled") === "yes";
  if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code)) return { error: "Use 3–40 letters, numbers, hyphens or underscores for the code." };
  if (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 730) return { error: "Enter a whole number of free days from 1 to 730." };
  try {
    await prisma.$transaction(async (tx) => {
      if (originalCode) {
        const existing = await tx.membershipPromotion.findUnique({ where: { code: originalCode } });
        if (!existing || existing.archived) throw new Error("OFFER_CHANGED");
      }
      if (!originalCode || code !== originalCode) {
        await tx.membershipPromotion.create({ data: { code, trialDays, enabled } });
        // Keep the old record for issued Checkout sessions and redemption history.
        if (originalCode) await tx.membershipPromotion.update({ where: { code: originalCode }, data: { enabled: false, archived: true } });
      } else await tx.membershipPromotion.update({ where: { code }, data: { trialDays, enabled } });
    });
  } catch (error) {
    return { error: error.code === "P2002" ? "That code already exists or was used previously. Choose another code." : "Could not save this coupon. Refresh the page and try again." };
  }
  revalidatePath("/admin/settings");
  return { code, trialDays, enabled, message: `${code} saved. ${enabled ? "Active" : "Disabled"} with ${trialDays} free days.` };
}

export async function setMembershipPromotionEnabledAction(_previous, formData) {
  await requireAdmin();
  const enabled = formData.get("enabled") === "yes";
  await prisma.membershipPromotion.upsert({ where: { code: MEMBERSHIP_OFFER_CODE }, create: { code: MEMBERSHIP_OFFER_CODE, enabled }, update: { enabled } });
  revalidatePath("/admin/settings");
  return { enabled, message: `LOCAL90 is now ${enabled ? "enabled" : "disabled"}.` };
}
