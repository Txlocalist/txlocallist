import { getAccountAccess } from "@/lib/account-access";
import { advanceProspectRevision, lockProspects } from "@/lib/prospect-store";

// Called inside the caller's transaction after Stripe's authoritative state is
// stored. The one-time marker never reapproves moderated or previously live posts.
export async function activateClaimedProspects(userId, db) {
  await lockProspects(db);
  const pending = await db.businessProspect.findMany({
    where: { claimedById: userId, claimedAt: { not: null }, activatedAt: null, cityId: { not: null }, businessId: { not: null }, contacts: { some: {} } },
    select: { id: true, businessId: true },
  });
  if (!pending.length) return [];
  const access = await getAccountAccess(userId, db);
  if (!access?.hasCreatorAccess || access.deletedAt) return [];
  const activated = [];
  const now = new Date();
  for (const prospect of pending) {
    const updated = await db.business.updateMany({
      where: { id: prospect.businessId, ownerId: userId, deletedAt: null, status: "DRAFT", publishedAt: null },
      data: { status: "ACTIVE", publishedAt: now, planId: access.activePlanId },
    });
    if (!updated.count) continue;
    await db.businessProspect.update({ where: { id: prospect.id }, data: { activatedAt: now } });
    await db.auditLog.create({ data: { actorId: userId, action: "PROSPECT_ACTIVATE", entity: "Business", entityId: prospect.businessId } });
    activated.push(prospect.businessId);
  }
  if (activated.length) await advanceProspectRevision(db);
  return activated;
}
