"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getAccountAccess } from "@/lib/account-access";
import { isUncategorizedCity } from "@/lib/cities";
import { prisma } from "@/lib/prisma";
import { activateClaimedProspects } from "@/lib/prospect-activation";
import { currentSetupId, findSetupListing } from "@/lib/owner-setup";

export async function saveSetupDetails(previous, form) {
  const user = await requireUser();
  const field = key => String(form.get(key) || "").trim();
  const id = await currentSetupId(user.id);
  const name = field("name");
  const description = field("description");
  const cityId = field("cityId");
  const address = field("address");
  const phone = field("phone");
  const website = field("website");
  if (name.length < 3 || name.length > 150 || description.length < 20 || description.length > 4000 ||
      address.length > 250 || phone.length > 40 || website.length > 2048) {
    return { error: "Use a business name of 3–150 characters and a description of 20–4,000 characters. Check the contact field lengths." };
  }
  if (website && (!URL.canParse(website) || !["http:", "https:"].includes(new URL(website).protocol))) {
    return { error: "Enter a website starting with https:// or http://." };
  }
  const city = await prisma.city.findUnique({ where: { id: cityId } });
  if (!city || isUncategorizedCity(city)) return { error: "Choose an available Texas city." };
  const values = { name, description, cityId, address, phone: phone || null, website: website || null };
  const readableName = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 75) || "business";
  await prisma.$transaction(async tx => {
    // A conflict can also mean a second request has already submitted this draft.
    await tx.business.createMany({ data: [{ ...values, id, ownerId: user.id, slug: readableName + "-" + id.slice(-12), status: "DRAFT" }], skipDuplicates: true });
    await tx.business.updateMany({ where: { id, ownerId: user.id, status: "DRAFT", deletedAt: null }, data: values });
  });
  redirect("/dashboard/get-started?listing=" + encodeURIComponent(id));
}

export async function submitSetupListing() {
  const user = await requireUser();
  const id = await currentSetupId(user.id);
  const access = await getAccountAccess(user.id);
  if (access?.hasCreatorAccess) {
    await prisma.business.updateMany({
      where: { id, ownerId: user.id, status: "DRAFT", deletedAt: null },
      data: { status: "PENDING", planId: access.activePlanId },
    });
    revalidatePath("/dashboard/businesses");
    revalidatePath("/admin/posts");
  }
  redirect("/dashboard/get-started?listing=" + encodeURIComponent(id));
}

export async function activateSetupClaim(formData) {
  const user = await requireUser();
  const id = String(formData.get("listing") || "");
  const listing = id && await findSetupListing(user.id, id);
  if (!listing?.importedProspect) redirect("/dashboard/get-started");
  if (listing.status === "DRAFT") {
    await prisma.$transaction(tx => activateClaimedProspects(user.id, tx));
  }
  redirect("/dashboard/get-started?listing=" + encodeURIComponent(id));
}
