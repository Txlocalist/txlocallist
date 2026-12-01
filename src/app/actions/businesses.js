"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { getAccountAccess } from "@/lib/account-access";
import { sendNewApplicationEmail } from "@/lib/email";
import { normalizeBusinessHoursInput } from "@/lib/business-hours";
import { MAX_BUSINESS_PHOTOS } from "@/lib/business-photos.mjs";
import { normalizeBusinessOffers } from "@/lib/business-offers";
import { normalizeBusinessOperations, hasPhysicalBusinessLocation } from "@/lib/business-operations";
import { isEventCategoryTagName } from "@/lib/event-categories.mjs";
import { getPublicBusinessWhere } from "@/lib/listing-visibility";
import { prisma } from "@/lib/prisma";
import { isUncategorizedCity, normalizeCityInput } from "@/lib/cities";
import { isMissingPrismaTableError, phase3SchemaMessage } from "@/lib/prisma-errors";

const MIN_NAME_LENGTH = 3;
const MIN_DESCRIPTION_LENGTH = 20;
const MAX_TAGS = 5;
const SOCIAL_PLATFORMS = ["facebook", "instagram", "linkedin", "tiktok", "youtube", "x"];

function getTextValue(formData, fieldName) {
  return formData.get(fieldName)?.toString().trim() ?? "";
}

function buildErrorState(error, fieldErrors = {}) {
  return {
    error,
    fieldErrors,
  };
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validateBusinessPhotos(photos) {
  if (photos === undefined) return null;
  if (!Array.isArray(photos)) return "Choose valid business photos.";
  if (photos.length > MAX_BUSINESS_PHOTOS) {
    return `Upload up to ${MAX_BUSINESS_PHOTOS} business photos.`;
  }
  if (photos.some((photo) => !photo || !isValidHttpUrl(photo.url))) {
    return "Each business photo must have a valid image URL.";
  }
  return null;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeIdList(values = []) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map((value) => value?.toString().trim()).filter(Boolean))];
}

function normalizeHiringRoles(values = []) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map((value) => value?.toString().trim()).filter(Boolean))];
}

function normalizeSocialLinks(values = {}) {
  return SOCIAL_PLATFORMS.map((platform) => ({ platform, url: values?.[platform]?.toString().trim() || "" }))
    .filter((link) => link.url);
}

function normalizeNewTagNames(value = "") {
  return [...new Set(value.toString().split(",").map((name) => name.trim().slice(0, 50)).filter((name) => slugify(name)))];
}

async function areBusinessTagIdsValid(tagIds) {
  if (tagIds.length === 0) return true;

  const selectedTags = await prisma.tag.findMany({
    where: { id: { in: tagIds } },
    select: { id: true, name: true },
  });

  return (
    selectedTags.length === tagIds.length &&
    selectedTags.every((tag) => !isEventCategoryTagName(tag.name))
  );
}

async function resolveCity({ cityId, cityName }) {
  if (cityId) return prisma.city.findUnique({ where: { id: cityId } });
  const input = normalizeCityInput(cityName);
  if (input.error) return null;
  const { name, slug } = input;
  return prisma.city.upsert({
    where: { slug },
    update: {},
    create: { name, slug, state: "Texas" },
  });
}

function parseStoredHiringRoles(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeHiringRoles(parsed);
  } catch {
    return [];
  }
}

/**
 * Generate a unique slug from business name and city.
 * Format: "business-name-city"
 */
function generateSlug(name, city) {
  return slugify(`${name}-${city}`);
}

/**
 * Create a new business listing (starts in DRAFT status, Free tier).
 *
 * Form fields:
 *   - name (required)
 *   - description (required, min 20 chars)
 *   - address, addressName, zipCode (optional)
 *   - cityId (required, foreign key to City)
 *   - state (optional, defaults to "Texas")
 *   - country (optional, defaults to "USA")
 *   - phone (optional)
 *   - email (optional)
 *   - website (optional, must be valid URL)
 *   - isHiring (optional, boolean checkbox)
 *   - categoryIds (optional, comma-separated or array)
 *   - tagIds (optional, comma-separated or array)
 *   - photoUrl (optional, must be valid URL)
 *   - photoAlt (optional, alt text for photo)
 */
export async function createBusinessAction(_prevState, formData) {
  const user = await requireUser();

  const billingState = await getAccountAccess(user.id);
  if (!billingState?.hasCreatorAccess) {
    return buildErrorState("Creator access is required before creating a listing.");
  }

  // Extract form fields
  const name = getTextValue(formData, "name");
  const description = getTextValue(formData, "description");
  const address = getTextValue(formData, "address");
  const addressName = getTextValue(formData, "addressName");
  const zipCode = getTextValue(formData, "zipCode");
  const cityId = getTextValue(formData, "cityId");
  const state = getTextValue(formData, "state") || "Texas";
  const country = getTextValue(formData, "country") || "USA";
  const phone = getTextValue(formData, "phone");
  const email = getTextValue(formData, "email");
  const website = getTextValue(formData, "website");
  const isHiring = formData.get("isHiring") === "on";
  const hiringRoles = normalizeHiringRoles(formData.getAll("hiringRoles"));
  const photoUrl = getTextValue(formData, "photoUrl");
  const photoAlt = getTextValue(formData, "photoAlt") || name;

  // Parse category and tag IDs (support both comma-separated strings and arrays)
  const categoryIds = [
    ...new Set(
      formData
        .getAll("categoryIds")
        .map((v) => v.toString().trim())
        .filter(Boolean)
    ),
  ];
  const tagIds = [
    ...new Set(
      formData
        .getAll("tagIds")
        .map((v) => v.toString().trim())
        .filter(Boolean)
    ),
  ];

  const fieldErrors = {};
  let operations = {};
  try {
    operations = normalizeBusinessOperations(Object.fromEntries(
      ["operationType", "calendarUrl", "appointmentContact", "additionalCommunities"]
        .filter((key) => formData.has(key)).map((key) => [key, getTextValue(formData, key)]),
    ));
    if (formData.has("operationTypes")) operations = { ...operations, ...normalizeBusinessOperations({ operationTypes: formData.getAll("operationTypes") }) };
  } catch (error) {
    fieldErrors.operationType = error.message;
  }
  let offers;
  if (formData.has("offers")) {
    try {
      offers = normalizeBusinessOffers(JSON.parse(formData.get("offers")));
    } catch (error) {
      fieldErrors.offers = error instanceof SyntaxError ? "Enter a valid list of offers." : error.message;
    }
  }

  // Validation
  if (name.length < MIN_NAME_LENGTH) {
    fieldErrors.name = `Use at least ${MIN_NAME_LENGTH} characters for the name.`;
  }

  if (description.length < MIN_DESCRIPTION_LENGTH) {
    fieldErrors.description = `Use at least ${MIN_DESCRIPTION_LENGTH} characters for the description.`;
  }

  if (!cityId) {
    fieldErrors.cityId = "Select a city.";
  }

  if (website && !isValidHttpUrl(website)) {
    fieldErrors.website = "Enter a valid website URL starting with http:// or https://.";
  }

  if (photoUrl && !isValidHttpUrl(photoUrl)) {
    fieldErrors.photoUrl = "Enter a valid photo URL starting with http:// or https://.";
  }

  if (isHiring && hiringRoles.length === 0) {
    fieldErrors.hiringRoles = "Add at least one hiring role when hiring is enabled.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return buildErrorState("Fix the highlighted fields and try again.", fieldErrors);
  }

  // Verify city exists
  const city = await prisma.city.findUnique({ where: { id: cityId } });
  if (!city || isUncategorizedCity(city)) {
    return buildErrorState("Selected city not found.", { cityId: "City does not exist." });
  }

  // Verify categories exist (if any selected)
  if (categoryIds.length > 0) {
    const selectedCategories = await prisma.category.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true },
    });

    if (selectedCategories.length !== categoryIds.length) {
      return buildErrorState("One or more selected categories are no longer available.", {
        categoryIds: "Reload the page and select categories again.",
      });
    }
  }

  // Event categories share the Tag table, but are reserved for events.
  if (!(await areBusinessTagIdsValid(tagIds))) {
    return buildErrorState("One or more selected tags are not available for business listings.", {
      tagIds: "Reload the page and select business tags again.",
    });
  }

  if (!billingState.activePlanId) {
    return buildErrorState("System error: Paid plan not found. Please contact support.");
  }

  // Generate unique slug
  const baseSlug = generateSlug(name, city.name);
  let slug = baseSlug;
  let slugCounter = 1;

  // Check for slug conflicts (within the same city) and increment if needed
  while (
    await prisma.business.findFirst({
      where: { slug, cityId },
    })
  ) {
    slug = `${baseSlug}-${slugCounter}`;
    slugCounter++;
  }

  // Create the business
  const business = await prisma.business.create({
    data: {
      slug,
      name,
      description,
      ...operations,
      address: !hasPhysicalBusinessLocation(operations) ? "" : address,
      addressName: addressName || null,
      zipCode: !hasPhysicalBusinessLocation(operations) ? "" : zipCode,
      cityId,
      state,
      country,
      phone: phone || null,
      email: email || null,
      website: website || null,
      isHiring,
      hiringRoles: JSON.stringify(hiringRoles),
      ownerId: user.id,
      planId: billingState.activePlanId,
      status: "DRAFT",
      ...(offers !== undefined ? { offers: { create: offers } } : {}),
      // Attach categories
      categories:
        categoryIds.length > 0
          ? {
              create: categoryIds.map((categoryId) => ({ categoryId })),
            }
          : undefined,
      // Attach tags
      tags:
        tagIds.length > 0
          ? {
              create: tagIds.map((tagId) => ({ tagId })),
            }
          : undefined,
      // Create initial photo if provided
      photos:
        photoUrl
          ? {
              create: [
                {
                  url: photoUrl,
                  alt: photoAlt,
                  order: 0,
                },
              ],
            }
          : undefined,
    },
  });

  revalidatePath("/dashboard/businesses");
  revalidatePath("/search");
  revalidatePath("/results");

  // Redirect to the edit page so they can add more photos and publish
  redirect(`/dashboard/businesses/${business.id}/edit?created=1`);
}

/**
 * Submit a business listing for admin review.
 */
export async function publishBusinessAction(businessId) {
  const user = await requireUser();
  const billingState = await getAccountAccess(user.id);

  if (!billingState?.hasCreatorAccess) {
    return { success: false, message: "Creator access is required before submitting a listing." };
  }

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: {
      ownerId: true,
      deletedAt: true,
      status: true,
      slug: true,
      name: true,
      owner: { select: { email: true } },
    },
  });

  if (!business || business.deletedAt) {
    return { success: false, message: "Business not found." };
  }

  if (business.ownerId !== user.id && user.role !== "ADMIN") {
    return { success: false, message: "You don't have permission to submit this business." };
  }

  if (["ARCHIVED", "SUSPENDED"].includes(business.status)) {
    return { success: false, message: "This listing cannot be submitted." };
  }

  if (business.status === "ACTIVE") {
    return { success: false, message: "Business is already approved and live." };
  }

  if (business.status === "PENDING") {
    return { success: false, message: "Business is already waiting for admin review." };
  }

  await prisma.business.update({
    where: { id: businessId, ...(user.role === "ADMIN" ? {} : { ownerId: user.id }), deletedAt: null, status: { notIn: ["ARCHIVED", "SUSPENDED"] } },
    data: {
      status: "PENDING",
      publishedAt: null,
    },
  });

  revalidatePath(`/business/${business.slug}`);
  revalidatePath("/search");
  revalidatePath("/results");
  revalidatePath("/dashboard/businesses");

  return { success: true, message: "Business submitted for review." };
}

/**
 * Pause a business listing (changes status from ACTIVE → PAUSED).
 */
export async function pauseBusinessAction(businessId) {
  const user = await requireUser();
  const access = await getAccountAccess(user.id);
  if (!access?.hasCreatorAccess) {
    return buildErrorState("Creator access is required to manage this business.");
  }

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { ownerId: true, status: true, deletedAt: true },
  });

  if (!business || business.deletedAt) {
    return buildErrorState("Business not found.");
  }

  if (business.ownerId !== user.id && user.role !== "ADMIN") {
    return buildErrorState("You don't have permission to pause this business.");
  }

  if (business.status !== "ACTIVE") {
    return buildErrorState("Only active listings can be paused.");
  }

  await prisma.business.update({
    where: { id: businessId, ...(user.role === "ADMIN" ? {} : { ownerId: user.id }), deletedAt: null, status: "ACTIVE" },
    data: { status: "PAUSED" },
  });

  revalidatePath(`/business/${businessId}`);
  revalidatePath("/search");
  revalidatePath("/results");

  return { success: true, message: "Business paused successfully." };
}

/**
 * Archive a business listing (soft-delete).
 */
export async function archiveBusinessAction(businessId, confirmed = false) {
  const { deleteOwnedBusinessAction } = await import("@/app/actions/listing-deletion");
  return deleteOwnedBusinessAction({ id: businessId, confirmed });
}

/**
 * Create a business from form data (plain object format).
 * Used by the dashboard create form component.
 */
export async function createBusinessFromFormAction(data) {
  const user = await requireUser();
  const categoryIds = normalizeIdList(data.categoryIds);
  const tagIds = normalizeIdList(data.tagIds);
  const isHiring = Boolean(data.isHiring);
  const hiringRoles = normalizeHiringRoles(data.hiringRoles);
  const socialLinks = normalizeSocialLinks(data.socialLinks);
  const newTagNames = normalizeNewTagNames(data.newTags);

  if (newTagNames.some(isEventCategoryTagName)) {
    return { success: false, message: "Event categories cannot be used as business tags." };
  }

  const billingState = await getAccountAccess(user.id);
  if (!billingState?.hasCreatorAccess) {
    return { success: false, message: "Creator access is required before creating a listing." };
  }

  let operations;
  try { operations = normalizeBusinessOperations(data); }
  catch (error) { return { success: false, message: error.message }; }
  const nonPhysical = !hasPhysicalBusinessLocation(operations);

  // Validation
  if (!data.name || data.name.trim().length < MIN_NAME_LENGTH) {
    return { success: false, message: `Business name must be at least ${MIN_NAME_LENGTH} characters.` };
  }

  if (!data.description || data.description.trim().length < MIN_DESCRIPTION_LENGTH) {
    return { success: false, message: `Description must be at least ${MIN_DESCRIPTION_LENGTH} characters.` };
  }

  if (!data.cityId && !data.cityName?.trim()) {
    return { success: false, message: "Choose a city or enter a new Texas city." };
  }

  if (data.website && !isValidHttpUrl(data.website)) {
    return { success: false, message: "Enter a valid website URL." };
  }
  if (tagIds.length + newTagNames.length > MAX_TAGS) return { success: false, message: `Choose or suggest up to ${MAX_TAGS} tags total.` };
  if (socialLinks.some((link) => !isValidHttpUrl(link.url))) return { success: false, message: "Enter valid social links starting with http:// or https://." };
  const photoError = validateBusinessPhotos(data.photos);
  if (photoError) return { success: false, message: photoError };
  let offers;
  try {
    offers = normalizeBusinessOffers(data.offers);
  } catch (error) {
    return { success: false, message: error.message };
  }

  if (isHiring && hiringRoles.length === 0) {
    return { success: false, message: "Add at least one hiring role when hiring is enabled." };
  }

  // Verify city exists
  const city = await resolveCity(data);
  if (!city || isUncategorizedCity(city)) {
    return { success: false, message: "Selected city not found." };
  }

  // Verify categories exist
  if (categoryIds.length > 0) {
    const selectedCategories = await prisma.category.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true },
    });

    if (selectedCategories.length !== categoryIds.length) {
      return { success: false, message: "One or more selected categories are no longer available." };
    }
  }

  // Event categories share the Tag table, but are reserved for events.
  if (!(await areBusinessTagIdsValid(tagIds))) {
    return { success: false, message: "One or more selected tags are not available for business listings." };
  }

  let normalizedHours = [];

  try {
    normalizedHours = normalizeBusinessHoursInput(data.hours);
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Enter valid business hours and try again.",
    };
  }

  const lat =
    typeof data.latitude === "number"
      ? data.latitude
      : data.latitude
        ? parseFloat(data.latitude)
        : null;
  const lng =
    typeof data.longitude === "number"
      ? data.longitude
      : data.longitude
        ? parseFloat(data.longitude)
        : null;
  const inferredZipCode = data.address?.match(/\b\d{5}(?:-\d{4})?\b/)?.[0] ?? "";

  if (!billingState.activePlanId) {
    return { success: false, message: "System error: Paid plan not found. Please contact support." };
  }

  // Generate unique slug
  const baseSlug = generateSlug(data.name, city.name);
  let slug = baseSlug;
  let slugCounter = 1;

  while (
    await prisma.business.findFirst({
      where: { slug, cityId: city.id },
    })
  ) {
    slug = `${baseSlug}-${slugCounter}`;
    slugCounter++;
  }

  try {
    const business = await prisma.$transaction(async (tx) => {
      const createdBusiness = await tx.business.create({
        data: {
          slug,
          name: data.name.trim(),
          description: data.description.trim(),
          ...operations,
          addressName: data.addressName?.trim() || data.name.trim(),
          address: nonPhysical ? "" : data.address?.trim() || "",
          zipCode: nonPhysical ? "" : data.zipCode?.trim() || inferredZipCode,
          cityId: city.id,
          phone: data.phone?.trim() || null,
          email: data.email?.trim().toLowerCase() || null,
          website: data.website?.trim() || null,
          isHiring,
          hiringRoles: JSON.stringify(hiringRoles),
          lat: nonPhysical ? null : lat,
          lng: nonPhysical ? null : lng,
          ownerId: user.id,
          planId: billingState.activePlanId,
          status: "DRAFT",
          ...(offers !== undefined ? { offers: { create: offers } } : {}),
          categories:
            categoryIds.length > 0
              ? {
                  create: categoryIds.map((categoryId) => ({ categoryId })),
                }
              : undefined,
          photos:
            data.photos && data.photos.length > 0
              ? {
                  create: data.photos.map((photo, i) => ({
                    url: photo.url,
                    alt: photo.name || data.name?.trim() || "",
                    order: i,
                  })),
                }
              : undefined,
          socialLinks: socialLinks.length > 0 ? { create: socialLinks.map((link, order) => ({ ...link, order })) } : undefined,
        },
      });

      const requestedTagIds = [...tagIds];
      for (const tagName of newTagNames) {
        const tag = await tx.tag.upsert({ where: { slug: slugify(tagName) }, update: {}, create: { name: tagName, slug: slugify(tagName) } });
        requestedTagIds.push(tag.id);
      }
      if (requestedTagIds.length > 0) await tx.businessTag.createMany({ data: [...new Set(requestedTagIds)].map((tagId) => ({ businessId: createdBusiness.id, tagId })), skipDuplicates: true });

      if (normalizedHours.length > 0) {
        await tx.businessHours.createMany({
          data: normalizedHours.map((entry) => ({
            businessId: createdBusiness.id,
            dayOfWeek: entry.dayOfWeek,
            openTime: entry.openTime,
            closeTime: entry.closeTime,
            isClosed: entry.isClosed,
          })),
        });
      }

      return createdBusiness;
    });

    revalidatePath("/dashboard/businesses");
    revalidatePath("/search");
    revalidatePath("/results");

    return {
      success: true,
      message: "Business created successfully!",
      data: { id: business.id },
    };
  } catch (error) {
    console.error("Error creating business:", error);
    if (isMissingPrismaTableError(error)) {
      return {
        success: false,
        message: `${phase3SchemaMessage} Run the Prisma schema update before saving business hours.`,
      };
    }
    return { success: false, message: "Failed to create business. Please try again." };
  }
}

/**
 * Update an existing business listing.
 * Used by the dashboard edit form.
 */
export async function updateBusinessAction(businessId, data) {
  const user = await requireUser();
  const access = await getAccountAccess(user.id);
  if (!access?.hasCreatorAccess) {
    return { success: false, message: "Creator access is required to edit this business." };
  }
  let operations;
  try { operations = normalizeBusinessOperations(data); }
  catch (error) { return { success: false, message: error.message }; }
  const categoryIds = normalizeIdList(data.categoryIds);
  const tagIds = normalizeIdList(data.tagIds);
  const isHiring = Boolean(data.isHiring);
  const hiringRoles = normalizeHiringRoles(data.hiringRoles);
  const socialLinks = normalizeSocialLinks(data.socialLinks);
  const newTagNames = normalizeNewTagNames(data.newTags);

  if (newTagNames.some(isEventCategoryTagName)) {
    return { success: false, message: "Event categories cannot be used as business tags." };
  }

  // Verify ownership
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { ownerId: true, slug: true, status: true, deletedAt: true, cityId: true, operationType: true, operationTypes: true },
  });

  if (!business || business.deletedAt || business.status === "ARCHIVED") {
    return { success: false, message: "Business not found." };
  }

  if (business.ownerId !== user.id && user.role !== "ADMIN") {
    return { success: false, message: "You don't have permission to edit this business." };
  }
  const nonPhysical = !hasPhysicalBusinessLocation(operations.operationTypes === undefined ? business : operations);

  // Validation
  if (!data.name || data.name.trim().length < MIN_NAME_LENGTH) {
    return { success: false, message: `Business name must be at least ${MIN_NAME_LENGTH} characters.` };
  }

  if (!data.description || data.description.trim().length < MIN_DESCRIPTION_LENGTH) {
    return { success: false, message: `Description must be at least ${MIN_DESCRIPTION_LENGTH} characters.` };
  }

  if (!data.cityId) {
    return { success: false, message: "City is required." };
  }

  if (data.website && !isValidHttpUrl(data.website)) {
    return { success: false, message: "Enter a valid website URL." };
  }
  if (tagIds.length + newTagNames.length > MAX_TAGS) return { success: false, message: `Choose or suggest up to ${MAX_TAGS} tags total.` };
  if (socialLinks.some((link) => !isValidHttpUrl(link.url))) return { success: false, message: "Enter valid social links starting with http:// or https://." };

  const photoError = validateBusinessPhotos(data.photos);
  if (photoError) return { success: false, message: photoError };
  let offers;
  try {
    offers = normalizeBusinessOffers(data.offers);
  } catch (error) {
    return { success: false, message: error.message };
  }

  if (isHiring && hiringRoles.length === 0) {
    return { success: false, message: "Add at least one hiring role when hiring is enabled." };
  }

  // Verify city exists
  const city = await prisma.city.findUnique({ where: { id: data.cityId } });
  if (!city || (isUncategorizedCity(city) && business.cityId !== city.id)) {
    return { success: false, message: "Selected city not found." };
  }

  // Verify categories exist
  if (categoryIds.length > 0) {
    const selectedCategories = await prisma.category.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true },
    });

    if (selectedCategories.length !== categoryIds.length) {
      return { success: false, message: "One or more selected categories are no longer available." };
    }
  }

  // Event categories share the Tag table, but are reserved for events.
  if (!(await areBusinessTagIdsValid(tagIds))) {
    return { success: false, message: "One or more selected tags are not available for business listings." };
  }

  let normalizedHours = null;

  try {
    normalizedHours = Array.isArray(data.hours) ? normalizeBusinessHoursInput(data.hours) : null;
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Enter valid business hours and try again.",
    };
  }

  const lat =
    typeof data.latitude === "number"
      ? data.latitude
      : data.latitude
        ? parseFloat(data.latitude)
        : null;
  const lng =
    typeof data.longitude === "number"
      ? data.longitude
      : data.longitude
        ? parseFloat(data.longitude)
        : null;

  // Update business
  try {
    await prisma.$transaction(async (tx) => {
      await tx.business.update({
        where: { id: businessId, ...(user.role === "ADMIN" ? {} : { ownerId: user.id }), deletedAt: null, status: { not: "ARCHIVED" } },
        data: {
          name: data.name.trim(),
          description: data.description.trim(),
          ...operations,
          phone: data.phone || null,
          email: data.email?.trim().toLowerCase() || null,
          website: data.website?.trim() || null,
          isHiring,
          hiringRoles: JSON.stringify(hiringRoles),
          address: nonPhysical ? "" : data.address?.trim() || "",
          ...(nonPhysical ? { zipCode: "", addressName: null } : {}),
          cityId: data.cityId,
          ...(data.latitude !== undefined ? { lat: nonPhysical ? null : lat } : {}),
          ...(data.longitude !== undefined ? { lng: nonPhysical ? null : lng } : {}),
          categories: {
            deleteMany: {},
            ...(categoryIds.length > 0
              ? { create: categoryIds.map((categoryId) => ({ categoryId })) }
              : {}),
          },
          tags: { deleteMany: {} },
          ...(offers !== undefined ? { offers: { deleteMany: {}, create: offers } } : {}),
          ...(data.photos !== undefined ? {
            photos: {
              deleteMany: {},
              create: data.photos.map((photo, order) => ({
                url: photo.url,
                alt: photo.name || data.name.trim(),
                order,
              })),
            },
          } : {}),
          socialLinks: {
            deleteMany: {},
            ...(socialLinks.length > 0 ? { create: socialLinks.map((link, order) => ({ ...link, order })) } : {}),
          },
        },
      });
      const requestedTagIds = [...tagIds];
      for (const tagName of newTagNames) {
        const tag = await tx.tag.upsert({ where: { slug: slugify(tagName) }, update: {}, create: { name: tagName, slug: slugify(tagName) } });
        requestedTagIds.push(tag.id);
      }
      if (requestedTagIds.length > 0) await tx.businessTag.createMany({ data: [...new Set(requestedTagIds)].map((tagId) => ({ businessId, tagId })), skipDuplicates: true });

      if (normalizedHours) {
        await tx.businessHours.deleteMany({
          where: { businessId },
        });

        if (normalizedHours.length > 0) {
          await tx.businessHours.createMany({
            data: normalizedHours.map((entry) => ({
              businessId,
              dayOfWeek: entry.dayOfWeek,
              openTime: entry.openTime,
              closeTime: entry.closeTime,
              isClosed: entry.isClosed,
            })),
          });
        }
      }
    });

    revalidatePath("/dashboard/businesses");
    revalidatePath(`/business/${business.slug}`);
    revalidatePath("/search");
    revalidatePath("/results");

    return { success: true, message: "Business updated successfully!" };
  } catch (error) {
    console.error("Error updating business:", error);
    if (isMissingPrismaTableError(error)) {
      return {
        success: false,
        message: `${phase3SchemaMessage} Run the Prisma schema update before saving business hours.`,
      };
    }
    return { success: false, message: "Failed to update business. Please try again." };
  }
}

/**
 * Publish a business from a plain <form> action (reads businessId from FormData).
 * Used on the dashboard businesses list so DRAFT listings can be published
 * with a single button click from a server-rendered page.
 */
export async function publishBusinessFormAction(formData) {
  const businessId = formData.get("businessId")?.toString();
  if (!businessId) return;
  await publishBusinessAction(businessId);
  redirect("/dashboard/businesses?submitted=1");
}

/**
 * Submit a public business application.
 * Used by /business/[slug]/apply.
 */
export async function submitBusinessApplicationAction(data) {
  const slug = data?.slug?.toString().trim() ?? "";
  const firstName = data?.firstName?.toString().trim() ?? "";
  const lastName = data?.lastName?.toString().trim() ?? "";
  const email = data?.email?.toString().trim() ?? "";
  const role = data?.role?.toString().trim() ?? "";
  const resumeUrl = data?.resumeUrl?.toString().trim() ?? "";
  const resumeFileName = data?.resumeFileName?.toString().trim() ?? null;

  if (!slug) {
    return { success: false, message: "Invalid listing." };
  }
  if (!firstName) {
    return { success: false, message: "First name is required." };
  }
  if (!lastName) {
    return { success: false, message: "Last name is required." };
  }
  if (!email || !isValidEmail(email)) {
    return { success: false, message: "Enter a valid email address." };
  }
  if (!resumeUrl || !isValidHttpUrl(resumeUrl)) {
    return { success: false, message: "Upload your resume before applying." };
  }

  const business = await prisma.business.findUnique({
    where: { slug, ...getPublicBusinessWhere() },
    select: {
      id: true,
      name: true,
      owner: { select: { email: true } },
      status: true,
      isHiring: true,
      hiringRoles: true,
    },
  });

  if (!business || business.status !== "ACTIVE" || !business.isHiring) {
    return { success: false, message: "This business is not accepting applications right now." };
  }

  const hiringRoles = parseStoredHiringRoles(business.hiringRoles);
  if (hiringRoles.length === 0) {
    return { success: false, message: "No hiring roles are currently available for this listing." };
  }
  if (!role || !hiringRoles.includes(role)) {
    return { success: false, message: "Select a valid role before applying." };
  }

  let application;
  try {
    application = await prisma.businessApplication.create({
      data: {
        businessId: business.id,
        firstName,
        lastName,
        email: email.toLowerCase(),
        role,
        resumeUrl,
        resumeFileName,
      },
    });
  } catch (error) {
    console.error("Error submitting business application:", error);
    return { success: false, message: "Failed to submit application. Please try again." };
  }

  revalidatePath("/dashboard/applications");
  // The application is already saved. Email failure must not invite a duplicate submission.
  try {
    await sendNewApplicationEmail({
      to: business.owner.email,
      businessName: business.name,
      applicantName: `${firstName} ${lastName}`,
      role,
      applicationId: application.id,
    });
  } catch (error) {
    console.error("[applications] notification failed:", error);
  }

  return { success: true, message: "Application submitted successfully!" };
}
