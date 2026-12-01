import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getAccountAccess } from "@/lib/account-access";
import { getPublicBusinessWhere } from "@/lib/listing-visibility";
import { activateClaimedProspects } from "@/lib/prospect-activation";
import { normalizeProspectText, parseProspectSpreadsheet, prospectIdentity } from "@/lib/prospect-import-file";
import { advanceProspectRevision, campaignUrl, digest, getProspectTaxonomy, prospectError, prospectTransaction, validContactToken } from "@/lib/prospect-store";

export { getProspectTaxonomy };
export async function getContactBatches(db = prisma) {
  return db.businessProspectImportBatch.findMany({ select: { id: true, fileName: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
}
export async function getProspectImportState(db = prisma) {
  const [state, total, contacts, batches] = await Promise.all([
    db.businessProspectState.findUnique({ where: { id: "directory" } }),
    db.businessProspect.count(), db.businessProspectContact.count(),
    db.businessProspectImportBatch.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20 }),
  ]);
  return { revision: state?.revision ?? 0, total, contacts, batches: batches.map((b) => ({ ...b, createdAt: b.createdAt.toISOString() })) };
}

async function findExportedContacts(db, rows) {
  const tokens = new Set();
  for (const { landingPageUrl } of rows) {
    if (!landingPageUrl) continue;
    const token = landingPageUrl.split("/").at(-1);
    if (validContactToken(token) && landingPageUrl === campaignUrl(token)) tokens.add(token);
  }
  if (!tokens.size) return new Map();
  const contacts = await db.businessProspectContact.findMany({
    where: { token: { in: [...tokens] } }, select: { token: true, emailKey: true, prospectId: true },
  });
  return new Map(contacts.map((contact) => [campaignUrl(contact.token), contact]));
}

async function importPlan(db, parsed) {
  const [taxonomy, state] = await Promise.all([getProspectTaxonomy(db), db.businessProspectState.findUnique({ where: { id: "directory" } })]);
  const issues = [...parsed.issues];
  let issueCount = parsed.issueCount;
  const add = (row, field, message) => { issueCount++; if (issues.length < 100) issues.push({ row, field, message }); };
  const cities = new Map(taxonomy.cities.map((c) => [normalizeProspectText(c.name), c]));
  const categories = new Map(taxonomy.categories.map((c) => [normalizeProspectText(c.name), c]));
  const sources = [...new Set(parsed.rows.map((r) => r.sourceKey).filter(Boolean))];
  const identities = [...new Set(parsed.rows.map((r) => r.identityKey))];
  const linkedContacts = await findExportedContacts(db, parsed.rows);
  const linkedIds = [...new Set([...linkedContacts.values()].map((contact) => contact.prospectId))];
  const old = parsed.rows.length ? await db.businessProspect.findMany({ where: { OR: [{ identityKey: { in: identities } }, { sourceKey: { in: sources } }, { id: { in: linkedIds } }] } }) : [];
  const byId = new Map(old.map((prospect) => [prospect.id, prospect]));
  const bySource = new Map(old.filter((r) => r.sourceKey).map((r) => [r.sourceKey, r]));
  const byIdentity = new Map(old.map((r) => [r.identityKey, r]));
  const groups = new Map(), resolved = [];
  for (const row of parsed.rows) {
    const city = cities.get(normalizeProspectText(row.city));
    const category = row.category ? categories.get(normalizeProspectText(row.category)) : null;
    if (!city) { add(row.row, "Cities", `Unknown Texas city: ${row.city}. Add it in Admin → Cities, then preview again.`); continue; }
    if (row.category && !category) { add(row.row, "Category", `Unknown business category: ${row.category}.`); continue; }
    const sourceMatch = row.sourceKey ? bySource.get(row.sourceKey) : null;
    const identityMatch = byIdentity.get(row.identityKey);
    if (sourceMatch && identityMatch && sourceMatch.id !== identityMatch.id) { add(row.row, "Business", "The source URL and business details match different prospects. Correct this conflict."); continue; }
    const linkedContact = linkedContacts.get(row.landingPageUrl);
    const linkedProspect = linkedContact && byId.get(linkedContact.prospectId);
    if (linkedProspect && (
      linkedContact.emailKey !== row.emailKey || linkedProspect.cityId !== city.id ||
      normalizeProspectText(linkedProspect.name) !== normalizeProspectText(row.name) ||
      (sourceMatch && sourceMatch.id !== linkedProspect.id) || (identityMatch && identityMatch.id !== linkedProspect.id)
    )) {
      add(row.row, "Landing Page URL", "Use the exported link for this contact and business location.");
      continue;
    }
    const previous = sourceMatch || identityMatch || linkedProspect;
    if (!sourceMatch && previous?.sourceKey && row.sourceKey && previous.sourceKey !== row.sourceKey) { add(row.row, "Source URLs", "These business details match a prospect with a different source URL. Correct or remove the conflicting source."); continue; }
    const id = previous?.id || randomUUID();
    let group = groups.get(id);
    if (!group) {
      group = { id, previous: byId.get(id), incoming: {}, rows: [] };
      groups.set(id, group);
    }
    const incoming = { name: row.name, cityName: city.name, cityId: city.id, address: row.address, phone: row.phone, website: row.website, description: row.description, categoryId: category?.id ?? null, sourceKey: row.sourceKey };
    for (const [field, value] of Object.entries(incoming)) {
      if (!value) continue;
      if (group.incoming[field] && normalizeProspectText(group.incoming[field]) !== normalizeProspectText(value)) add(row.row, field, "Rows for the same business disagree. Use consistent listing details for each contact.");
      else group.incoming[field] = value;
    }
    group.rows.push(row.row);
    const match = { id, sourceKey: group.incoming.sourceKey || group.previous?.sourceKey };
    if (row.sourceKey) bySource.set(row.sourceKey, match);
    byIdentity.set(row.identityKey, match);
    resolved.push({ ...row, prospectId: id, cityId: city.id });
  }
  const entries = [...groups.values()].map((group) => {
    const previous = group.previous;
    const data = previous?.claimedAt ? { ...previous } : {
      id: group.id, name: "", cityName: "", cityId: null, address: "", phone: "", website: "", description: "", categoryId: null, sourceKey: null,
      ...previous, ...group.incoming,
    };
    data.identityKey = prospectIdentity(data);
    return { ...group, data, changed: Boolean(previous && !previous.claimedAt && Object.keys(group.incoming).some((key) => previous[key] !== data[key])) };
  });
  const nameLocations = new Map();
  for (const entry of entries) {
    const key = normalizeProspectText(entry.data.name) + "|" + entry.data.cityId;
    const others = nameLocations.get(key) || [];
    if (others.some((other) => !other.data.address || !entry.data.address)) add(entry.rows[0], "Address", "Rows with this name and city have ambiguous locations. Supply each address and a stable source URL.");
    others.push(entry); nameLocations.set(key, others);
  }
  const finalKeys = new Set();
  for (const entry of entries) {
    if (finalKeys.has(entry.data.identityKey)) add(entry.rows[0], "Business", "Multiple prospects resolve to the same business/location.");
    finalKeys.add(entry.data.identityKey);
  }
  // Missing addresses cannot silently merge or duplicate an existing location.
  const ambiguous = resolved.length ? await db.$queryRaw`
    SELECT r."row" FROM jsonb_to_recordset(${JSON.stringify(resolved)}::jsonb)
      AS r("row" integer, "name" text, "cityId" text, "address" text, "prospectId" text)
    JOIN "BusinessProspect" p ON p."cityId" = r."cityId" AND p."id" <> r."prospectId"
      AND lower(regexp_replace(btrim(p."name"), '[[:space:]]+', ' ', 'g')) = lower(regexp_replace(btrim(r."name"), '[[:space:]]+', ' ', 'g'))
      AND (btrim(p."address") = '' OR btrim(r."address") = '')
  ` : [];
  for (const match of ambiguous) add(match.row, "Address", "A prospect with this name and city has incomplete location details. To update it, use its original source URL or include its Landing Page URL from Manage Contacts.");
  // Full listings remain owned by their existing accounts; never create claim links
  // for an existing listing, including nonpublic drafts.
  const owned = resolved.length ? await db.$queryRaw`
    SELECT r."row", b."id" FROM jsonb_to_recordset(${JSON.stringify(resolved)}::jsonb)
      AS r("row" integer, "name" text, "cityId" text, "address" text)
    JOIN "Business" b ON b."cityId" = r."cityId" AND lower(regexp_replace(btrim(b."name"), '[[:space:]]+', ' ', 'g')) = lower(regexp_replace(btrim(r."name"), '[[:space:]]+', ' ', 'g'))
      AND (btrim(b."address") = '' OR btrim(r."address") = '' OR lower(regexp_replace(btrim(b."address"), '[[:space:]]+', ' ', 'g')) = lower(regexp_replace(btrim(r."address"), '[[:space:]]+', ' ', 'g')))
    WHERE b."deletedAt" IS NULL` : [];
  const byRow = new Map(resolved.map((r) => [r.row, r]));
  for (const match of owned) {
    const entry = groups.get(byRow.get(match.row)?.prospectId);
    if (entry?.previous?.businessId !== match.id) add(match.row, "Business", "This business matches an account-owned listing. Manage that listing in Admin → Posts.");
  }
  const contacts = entries.length ? await db.businessProspectContact.findMany({ where: { prospectId: { in: entries.map((e) => e.id) } } }) : [];
  const existingContactKeys = new Set(contacts.map((c) => `${c.prospectId}|${c.emailKey}`));
  const newKeys = new Set(resolved.map((r) => `${r.prospectId}|${r.emailKey}`).filter((key) => !existingContactKeys.has(key)));
  const previewAddresses = new Map(entries.map((entry) => [entry.id, entry.data.address]));
  return {
    fileHash: parsed.fileHash, revision: state?.revision ?? 0, taxonomyDigest: digest(taxonomy),
    canPublish: issueCount === 0 && resolved.length > 0, issues, issueCount,
    summary: { rows: parsed.rows.length, total: entries.length, missingAddress: entries.filter((entry) => !entry.data.address).length, added: entries.filter((e) => !e.previous).length, changed: entries.filter((e) => e.changed).length, unchanged: entries.filter((e) => e.previous && !e.changed).length, contactsAdded: newKeys.size, contactsExisting: new Set(resolved.map((r) => `${r.prospectId}|${r.emailKey}`)).size - newKeys.size },
    rows: resolved.slice(0, 100).map((r) => ({ row: r.row, name: r.name, city: r.city, email: r.email, address: previewAddresses.get(r.prospectId) })),
    entries, resolved, contacts,
  };
}
function publicPlan(plan) { const { entries: _entries, resolved: _resolved, contacts: _contacts, ...preview } = plan; return preview; }

export async function previewProspectImport(file, db = prisma) {
  const parsed = await parseProspectSpreadsheet(file);
  return db.$transaction(async (tx) => publicPlan(await importPlan(tx, parsed)), { isolationLevel: "RepeatableRead", timeout: 60000 });
}

export async function commitProspectImport(file, expected, admin, db = prisma) {
  if (admin?.role !== "ADMIN") throw prospectError("Administrator access is required.", 403);
  const parsed = await parseProspectSpreadsheet(file);
  if (!expected?.fileHash || expected.fileHash !== parsed.fileHash) throw prospectError("The file changed. Preview it again.", 409);
  return prospectTransaction(async (tx) => {
    const plan = await importPlan(tx, parsed);
    if (plan.revision !== Number(expected.revision) || plan.taxonomyDigest !== expected.taxonomyDigest) throw prospectError("Prospects or directory settings changed. Preview again.", 409);
    if (!plan.canPublish) throw Object.assign(prospectError("Correct all spreadsheet issues before importing."), { issues: plan.issues });
    const data = plan.entries.filter((e) => !e.previous || e.changed).map((e) => e.data);
    if (data.length) await tx.$executeRaw`
      INSERT INTO "BusinessProspect" ("id","identityKey","sourceKey","name","cityName","cityId","address","phone","website","description","categoryId","createdAt","updatedAt")
      SELECT r."id",r."identityKey",r."sourceKey",r."name",r."cityName",r."cityId",r."address",r."phone",r."website",r."description",r."categoryId",CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
      FROM jsonb_to_recordset(${JSON.stringify(data)}::jsonb) AS r("id" text,"identityKey" text,"sourceKey" text,"name" text,"cityName" text,"cityId" text,"address" text,"phone" text,"website" text,"description" text,"categoryId" text)
      ON CONFLICT ("id") DO UPDATE SET "identityKey"=EXCLUDED."identityKey","sourceKey"=EXCLUDED."sourceKey","name"=EXCLUDED."name","cityName"=EXCLUDED."cityName","cityId"=EXCLUDED."cityId","address"=EXCLUDED."address","phone"=EXCLUDED."phone","website"=EXCLUDED."website","description"=EXCLUDED."description","categoryId"=EXCLUDED."categoryId","updatedAt"=CURRENT_TIMESTAMP
      WHERE "BusinessProspect"."claimedAt" IS NULL`;
    const contactMap = new Map(plan.contacts.map((c) => [`${c.prospectId}|${c.emailKey}`, c]));
    const newContacts = [];
    for (const row of plan.resolved) {
      const key = `${row.prospectId}|${row.emailKey}`;
      if (!contactMap.has(key)) {
        const contact = { id: randomUUID(), prospectId: row.prospectId, email: row.email, emailKey: row.emailKey, token: randomBytes(32).toString("base64url") };
        contactMap.set(key, contact); newContacts.push(contact);
      }
    }
    for (let offset = 0; offset < newContacts.length; offset += 1000) await tx.businessProspectContact.createMany({ data: newContacts.slice(offset, offset + 1000) });
    const batch = await tx.businessProspectImportBatch.create({ data: { fileName: file.name.slice(0, 255), fileHash: parsed.fileHash, importedBy: admin.email || admin.id, headers: parsed.headers, summary: plan.summary } });
    const sourceRows = plan.resolved.map((row) => ({ batchId: batch.id, rowNumber: row.row, contactId: contactMap.get(`${row.prospectId}|${row.emailKey}`).id, data: row.raw }));
    for (let offset = 0; offset < sourceRows.length; offset += 1000) await tx.businessProspectImportRow.createMany({ data: sourceRows.slice(offset, offset + 1000) });
    await advanceProspectRevision(tx);
    await tx.auditLog.create({ data: { actorId: admin.id, action: "PROSPECT_IMPORT", entity: "BusinessProspectImportBatch", entityId: batch.id, meta: JSON.stringify(plan.summary) } });
    return { ...await getProspectImportState(tx), batchId: batch.id };
  }, db, { taxonomy: true });
}

export async function getContactPreview(token, db = prisma) {
  if (!validContactToken(token)) return null;
  const contact = await db.businessProspectContact.findUnique({
    where: { token }, include: { prospect: { include: { city: true, category: true, business: { select: { id: true, slug: true, status: true, deletedAt: true, ownerId: true } } } } },
  });
  if (!contact) return null;
  const p = contact.prospect;
  let liveUrl = null;
  if (p.activatedAt && p.businessId) {
    const live = await db.business.findFirst({ where: { id: p.businessId, ...getPublicBusinessWhere() }, select: { slug: true } });
    if (live) liveUrl = `/business/${live.slug}`;
  }
  return { contactId: contact.id, prospectId: p.id, claimedById: p.claimedById, claimedAt: p.claimedAt, activatedAt: p.activatedAt, businessId: p.businessId, liveUrl,
    business: { id: p.id, name: p.name, description: p.description, phone: p.phone, website: p.website, address: p.address, city: { name: p.cityName }, state: "Texas", categories: p.category ? [{ category: { id: p.category.id, name: p.category.name, slug: p.category.slug } }] : [], tags: [], socialLinks: [], photos: [], offers: [], jobs: [], operationTypes: [], isHiring: false },
  };
}

export async function claimBusinessProspect(token, user, db = prisma) {
  if (!user?.id) throw prospectError("Sign in to claim this business.", 401);
  if (!validContactToken(token)) throw prospectError("This preview is unavailable.", 404);
  return prospectTransaction(async (tx) => {
    const contact = await tx.businessProspectContact.findUnique({ where: { token }, include: { prospect: { include: { city: true, business: true } } } });
    if (!contact) throw prospectError("This preview is no longer available.", 404);
    let p = contact.prospect;
    if (p.claimedAt && p.claimedById !== user.id) throw prospectError("This business has already been claimed by another account.", 409);
    if (p.claimedAt && (!p.business || p.business.deletedAt || ["ARCHIVED", "SUSPENDED", "DENIED"].includes(p.business.status))) throw prospectError("This listing is unavailable. Contact support.", 409);
    if (!p.cityId || !p.city || p.city.slug === "uncategorized") throw prospectError("The business city needs an administrator's correction before claiming.", 409);
    const access = await getAccountAccess(user.id, tx);
    if (!access || access.deletedAt) throw prospectError("Sign in to an active account.", 401);
    if (!p.claimedAt) {
      const duplicate = await tx.business.findFirst({ where: { deletedAt: null, cityId: p.cityId, name: { equals: p.name, mode: "insensitive" }, OR: [{ address: { equals: p.address, mode: "insensitive" } }, { address: "" }, ...(p.address ? [] : [{}])] }, select: { id: true } });
      if (duplicate) throw prospectError("An account-owned listing already exists for this business. Contact support.", 409);
      const base = `${p.name}-${p.cityName}`.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120) || "business";
      const business = await tx.business.create({ data: {
        slug: `${base}-${randomBytes(5).toString("hex")}`, name: p.name, description: p.description, address: p.address,
        phone: p.phone || null, website: p.website || null, cityId: p.cityId, ownerId: user.id, planId: access.activePlanId, status: "DRAFT",
        ...(p.categoryId ? { categories: { create: { categoryId: p.categoryId } } } : {}),
      } });
      p = await tx.businessProspect.update({ where: { id: p.id }, data: { businessId: business.id, claimedById: user.id, claimedAt: new Date() } });
      await advanceProspectRevision(tx);
      await tx.auditLog.create({ data: { actorId: user.id, action: "PROSPECT_CLAIM", entity: "Business", entityId: business.id } });
    }
    await activateClaimedProspects(user.id, tx);
    const business = await tx.business.findUnique({ where: { id: p.businessId }, select: { id: true, slug: true, status: true } });
    return { businessId: business.id, liveUrl: business.status === "ACTIVE" && access.hasCreatorAccess ? `/business/${business.slug}` : null };
  }, db, { taxonomy: true });
}
