import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

// One stable first-listing ID lets two tabs and repeated submissions resume the same draft.
export function firstListingId(ownerId) {
  return "setup-" + createHash("sha256").update(ownerId).digest("hex").slice(0, 32);
}

// A soft-deleted listing keeps its primary key. Derive the next stable slot
// without reviving a record the owner or an administrator removed.
export async function currentSetupId(ownerId) {
  let id = firstListingId(ownerId);
  while ((await prisma.business.findUnique({ where: { id }, select: { deletedAt: true } }))?.deletedAt) {
    id = firstListingId(id);
  }
  return id;
}

export async function findSetupListing(ownerId, listingId) {
  return prisma.business.findFirst({
    where: { id: listingId || await currentSetupId(ownerId), ownerId, deletedAt: null },
    select: {
      id: true, name: true, description: true, cityId: true, address: true, phone: true, website: true,
      slug: true, status: true, city: { select: { name: true } },
      importedProspect: { select: { id: true, activatedAt: true } },
    },
  });
}
