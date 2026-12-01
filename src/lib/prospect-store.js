import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSiteUrl } from "@/lib/stripe";

export const PROSPECT_LOCK = "txlocalist:business-prospects";
export const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const campaignUrl = (token) => `${getSiteUrl()}/listing-preview/${token}`;
export const validContactToken = (token) => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
export function prospectError(message, status = 400) { return Object.assign(new Error(message), { status }); }
export async function lockProspects(db) {
  await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${PROSPECT_LOCK}))`;
}
export async function advanceProspectRevision(db) {
  await db.businessProspectState.upsert({ where: { id: "directory" }, create: { id: "directory", revision: 1 }, update: { revision: { increment: 1 } } });
}
export function prospectTransaction(work, db = prisma, { taxonomy = false } = {}) {
  return db.$transaction(async (tx) => {
    if (taxonomy) {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('txlocalist:city-management'))`;
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('txlocalist:categories:business'))`;
    }
    await lockProspects(tx); return work(tx); }, { timeout: 60000, maxWait: 15000 });
}
export async function getProspectTaxonomy(db = prisma) {
  const [cities, categories] = await Promise.all([
    db.city.findMany({ where: { slug: { not: "uncategorized" }, state: { in: ["Texas", "TX"], mode: "insensitive" } }, select: { id: true, name: true, slug: true }, orderBy: { id: "asc" } }),
    db.category.findMany({ select: { id: true, name: true, slug: true }, orderBy: { id: "asc" } }),
  ]);
  return { cities, categories };
}
export function contactStatus(prospect) {
  return prospect.activatedAt ? "Activated" : prospect.claimedAt ? "Awaiting subscription" : "Unclaimed";
}
