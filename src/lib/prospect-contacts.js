import { prisma } from "@/lib/prisma";
import { createProspectSpreadsheet, isProspectAddressHeader, PROSPECT_HEADERS } from "@/lib/prospect-import-file";
import { advanceProspectRevision, campaignUrl, contactStatus, digest, prospectError, prospectTransaction, validContactToken } from "@/lib/prospect-store";

export const CONTACT_PAGE_SIZE = 50;
const MAX_SELECTION = 10000;
export function contactFilters(input = {}) {
  const read = (key, max = 200) => String(input[key] ?? "").trim().slice(0, max);
  return { q: read("q"), cityId: read("cityId"), batchId: read("batchId"), opened: ["opened", "unopened"].includes(input.opened) ? input.opened : "", status: ["unclaimed", "pending", "activated"].includes(input.status) ? input.status : "", sort: ["newest", "oldest", "email", "business", "last-opened", "most-visits"].includes(input.sort) ? input.sort : "newest" };
}
export function contactWhere(input = {}, campaignOnly = false) {
  const f = contactFilters(input);
  const AND = [];
  if (f.q) AND.push({ OR: [{ email: { contains: f.q, mode: "insensitive" } }, { prospect: { name: { contains: f.q, mode: "insensitive" } } }, { prospect: { cityName: { contains: f.q, mode: "insensitive" } } }] });
  if (f.cityId) AND.push({ prospect: { cityId: f.cityId } });
  if (f.batchId) AND.push({ sourceRows: { some: { batchId: f.batchId } } });
  if (f.opened) AND.push({ firstOpenedAt: f.opened === "opened" ? { not: null } : null });
  if (f.status === "unclaimed") AND.push({ prospect: { claimedAt: null } });
  if (f.status === "pending") AND.push({ prospect: { claimedAt: { not: null }, activatedAt: null } });
  if (f.status === "activated") AND.push({ prospect: { activatedAt: { not: null } } });
  if (campaignOnly) AND.push({ emailKey: { not: "" }, prospect: { activatedAt: null } });
  return AND.length ? { AND } : {};
}
function contactOrder(sort) {
  const first = { newest: { createdAt: "desc" }, oldest: { createdAt: "asc" }, email: { emailKey: "asc" }, business: { prospect: { name: "asc" } }, "last-opened": { lastOpenedAt: { sort: "desc", nulls: "last" } }, "most-visits": { visitCount: "desc" } }[sort] || { createdAt: "desc" };
  return [first, { id: "asc" }];
}
const contactInclude = {
  prospect: { select: { id: true, name: true, address: true, cityId: true, cityName: true, claimedAt: true, activatedAt: true } },
  sourceRows: { orderBy: [{ createdAt: "desc" }, { rowNumber: "desc" }], take: 1, include: { batch: { select: { id: true, fileName: true } } } },
};
function serializeContact(row) {
  return { id: row.id, email: row.email, prospectId: row.prospectId, business: row.prospect.name, city: row.prospect.cityName, address: row.prospect.address,
    url: campaignUrl(row.token), status: contactStatus(row.prospect),
    firstOpenedAt: row.firstOpenedAt?.toISOString() ?? null, lastOpenedAt: row.lastOpenedAt?.toISOString() ?? null, visitCount: row.visitCount,
    createdAt: row.createdAt.toISOString(), batch: row.sourceRows[0]?.batch ?? null };
}
export async function listProspectContacts(input = {}, db = prisma) {
  const filters = contactFilters(input);
  const page = Math.max(1, Math.min(1000000, Number.parseInt(input.page, 10) || 1));
  return db.$transaction(async (tx) => {
    const where = contactWhere(filters);
    const total = await tx.businessProspectContact.count({ where });
    const currentPage = Math.min(page, Math.max(1, Math.ceil(total / CONTACT_PAGE_SIZE)));
    const rows = await tx.businessProspectContact.findMany({ where, include: contactInclude, orderBy: contactOrder(filters.sort), take: CONTACT_PAGE_SIZE, skip: (currentPage - 1) * CONTACT_PAGE_SIZE });
    return { rows: rows.map(serializeContact), total, page: currentPage, pageSize: CONTACT_PAGE_SIZE, filters };
  }, { isolationLevel: "RepeatableRead" });
}
export async function getContactHistory(id, page = 1, db = prisma) {
  const row = await db.businessProspectContact.findUnique({ where: { id }, include: contactInclude });
  if (!row) throw prospectError("This contact has been deleted.", 404);
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const visits = await db.businessProspectVisit.findMany({ where: { contactId: id }, orderBy: [{ openedAt: "desc" }, { id: "desc" }], skip: (currentPage - 1) * 50, take: 50 });
  return { ...serializeContact(row), source: row.sourceRows[0]?.data ?? {}, visits: visits.map((v) => ({ id: v.id, openedAt: v.openedAt.toISOString() })), historyPage: currentPage, hasMore: currentPage * 50 < row.visitCount };
}
export async function resolveContactSelection(selection, db, { allowEmpty = false } = {}) {
  let ids;
  if (selection?.allMatching === true) {
    ids = (await db.businessProspectContact.findMany({ where: contactWhere(selection.filters), select: { id: true }, orderBy: { id: "asc" }, take: MAX_SELECTION + 1 })).map((c) => c.id);
  } else {
    if (!Array.isArray(selection?.ids) || selection.ids.some((id) => typeof id !== "string" || !id || id.length > 100)) throw prospectError("Select valid contacts.");
    ids = [...new Set(selection.ids)].sort();
  }
  if (ids.length > MAX_SELECTION) throw prospectError("Select no more than 10,000 contacts. Narrow the filters first.");
  if (!allowEmpty && !ids.length) throw prospectError("Select at least one contact.");
  return ids;
}
async function deletionPlan(ids, db) {
  const contacts = await db.businessProspectContact.findMany({ where: { id: { in: ids } }, select: { id: true, prospectId: true } });
  if (contacts.length !== ids.length) throw prospectError("The selection changed. Refresh the contact list and review deletion again.", 409);
  const grouped = new Map();
  for (const contact of contacts) grouped.set(contact.prospectId, (grouped.get(contact.prospectId) || 0) + 1);
  const prospects = await db.businessProspect.findMany({ where: { id: { in: [...grouped.keys()] } }, include: { _count: { select: { contacts: true } }, business: { select: { status: true, deletedAt: true } } }, orderBy: { id: "asc" } });
  const empty = prospects.filter((p) => p._count.contacts === grouped.get(p.id));
  const impact = { contactsRemoved: contacts.length, linksRevoked: contacts.length, previewsRemoved: empty.filter((p) => !p.activatedAt).length, pendingActivationsCanceled: empty.filter((p) => p.claimedAt && !p.activatedAt && p.businessId).length, subscribedListingsPreserved: prospects.filter((p) => p.activatedAt && p.businessId).length };
  const snapshot = { ids: [...ids].sort(), prospects: prospects.map((p) => ({ id: p.id, contacts: p._count.contacts, claimedAt: p.claimedAt, activatedAt: p.activatedAt, businessId: p.businessId, business: p.business })), impact };
  return { ids: snapshot.ids, proof: digest(snapshot), impact, emptyIds: empty.map((p) => p.id) };
}
export async function previewContactDeletion(selection, db = prisma) {
  return prospectTransaction(async (tx) => {
    const plan = await deletionPlan(await resolveContactSelection(selection, tx), tx);
    const { emptyIds: _emptyIds, ...result } = plan;
    return result;
  }, db);
}
export async function deleteProspectContacts({ ids, proof, confirmed }, admin, db = prisma) {
  if (admin?.role !== "ADMIN") throw prospectError("Administrator access is required.", 403);
  if (confirmed !== true || typeof proof !== "string") throw prospectError("Review and confirm the deletion first.");
  return prospectTransaction(async (tx) => {
    const selected = await resolveContactSelection({ ids }, tx);
    const plan = await deletionPlan(selected, tx);
    if (proof !== plan.proof) throw prospectError("Contacts or listing status changed. Review deletion again.", 409);
    // Cascade only to outreach source rows and visit events. The prospect owns
    // the FK to Business, so deleting it NEVER cascades to an account listing.
    await tx.businessProspectContact.deleteMany({ where: { id: { in: selected } } });
    await tx.businessProspect.deleteMany({ where: { id: { in: plan.emptyIds }, contacts: { none: {} } } });
    await advanceProspectRevision(tx);
    await tx.auditLog.create({ data: { actorId: admin.id, action: "PROSPECT_CONTACTS_DELETE", entity: "BusinessProspectContact", entityId: plan.proof, meta: JSON.stringify({ ...plan.impact, ids: selected }) } });
    return plan.impact;
  }, db);
}
export async function exportProspectContacts({ filters = {}, selection, format = "csv", campaignOnly = true } = {}, db = prisma) {
  return db.$transaction(async (tx) => {
    const ids = selection ? await resolveContactSelection(selection, tx, { allowEmpty: true }) : null;
    const rows = await tx.businessProspectContact.findMany({
      where: { ...contactWhere(filters, campaignOnly), ...(ids ? { id: { in: ids } } : {}) },
      include: { prospect: { select: { address: true } }, sourceRows: { where: filters.batchId ? { batchId: filters.batchId } : {}, orderBy: [{ createdAt: "desc" }, { rowNumber: "desc" }], take: 1, include: { batch: { select: { headers: true } } } } },
      orderBy: [{ emailKey: "asc" }, { id: "asc" }],
    });
    const headers = new Set(rows.flatMap((r) => r.sourceRows[0]?.batch.headers || PROSPECT_HEADERS));
    const exported = rows.map((contact) => {
      const source = contact.sourceRows[0];
      const row = { ...source?.data, "Landing Page URL": campaignUrl(contact.token) };
      const addressHeaders = (source?.batch.headers || []).filter(isProspectAddressHeader);
      if (!addressHeaders.length) {
        headers.add("Address");
        row.Address = contact.prospect.address;
      } else if (contact.prospect.address) {
        const filled = addressHeaders.filter((header) => row[header]);
        for (const header of filled.length ? filled : [addressHeaders[0]]) row[header] = contact.prospect.address;
      }
      return row;
    });
    return createProspectSpreadsheet({ format, rows: exported, headers: headers.size ? [...headers] : PROSPECT_HEADERS });
  }, { isolationLevel: "RepeatableRead", timeout: 60000 });
}
export function shouldRecordProspectVisit({ role, userAgent = "", purpose = "" } = {}) {
  return !["ADMIN", "MANAGER"].includes(role) && !/prefetch|prerender/i.test(purpose) && !/bot\b|crawler|spider|preview|scanner|safelinks|headless|curl|wget|python-requests/i.test(userAgent);
}
export async function recordProspectVisit(token, eventId, context = {}, db = prisma) {
  if (!shouldRecordProspectVisit(context)) return { recorded: false };
  if (!validContactToken(token)) throw prospectError("Preview unavailable.", 404);
  if (typeof eventId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId)) throw prospectError("Invalid visit identifier.");
  return prospectTransaction(async (tx) => {
    const contact = await tx.businessProspectContact.findUnique({ where: { token }, select: { id: true, firstOpenedAt: true } });
    if (!contact) throw prospectError("Preview unavailable.", 404);
    const now = new Date();
    const recent = await tx.businessProspectVisit.count({ where: { contactId: contact.id, openedAt: { gte: new Date(now.getTime() - 60000) } } });
    if (recent >= 60) return { recorded: false };
    const inserted = await tx.businessProspectVisit.createMany({ data: [{ contactId: contact.id, eventId, openedAt: now }], skipDuplicates: true });
    if (!inserted.count) return { recorded: false };
    await tx.businessProspectContact.update({ where: { id: contact.id }, data: { firstOpenedAt: contact.firstOpenedAt || now, lastOpenedAt: now, visitCount: { increment: 1 } } });
    return { recorded: true };
  }, db);
}
