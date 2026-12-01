import { normalizeCityInput } from "@/lib/cities";

export const BUSINESS_OPERATION_TYPES = [
  { value: "ONLINE", label: "Virtual storefront online" },
  { value: "MARKETS", label: "Festival markets" },
  { value: "APPOINTMENT", label: "By appointment" },
  { value: "PHYSICAL", label: "Physical location" },
];

export function getBusinessOperationLabel(value) {
  if (value === "ONLINE_AND_MARKETS") return "Virtual storefront online + festival markets";
  return BUSINESS_OPERATION_TYPES.find((option) => option.value === value)?.label || "";
}

export function getBusinessOperationTypes(business) {
  if (Array.isArray(business.operationTypes)) return business.operationTypes;
  if (business.operationType === "ONLINE_AND_MARKETS") return ["ONLINE", "MARKETS"];
  return business.operationType ? [business.operationType] : [];
}

export function getBusinessOperationLabels(business) {
  return getBusinessOperationTypes(business).map(getBusinessOperationLabel).filter(Boolean);
}

export function hasPhysicalBusinessLocation(business) {
  // Listings created before operation types were introduced keep their address.
  const types = getBusinessOperationTypes(business);
  return types.length === 0 || types.includes("PHYSICAL");
}

export function normalizeBusinessOperations(input) {
  const result = {};
  if (input.operationTypes !== undefined || input.operationType !== undefined) {
    if (input.operationTypes !== undefined && !Array.isArray(input.operationTypes)) {
      throw new Error("Choose valid ways your business operates.");
    }
    const types = getBusinessOperationTypes(input);
    if (types.some((value) => !BUSINESS_OPERATION_TYPES.some((option) => option.value === value))) {
      throw new Error("Choose a valid way your business operates.");
    }
    result.operationTypes = BUSINESS_OPERATION_TYPES.map((option) => option.value).filter((value) => types.includes(value));
    // Keep older readers compatible while the array is rolled out.
    result.operationType = result.operationTypes.includes("PHYSICAL") ? "PHYSICAL"
      : types.includes("ONLINE") && types.includes("MARKETS") ? "ONLINE_AND_MARKETS"
        : types.includes("ONLINE") ? "ONLINE" : types.includes("APPOINTMENT") ? "APPOINTMENT" : null;
  }
  if (input.calendarUrl !== undefined) {
    const value = typeof input.calendarUrl === "string" ? input.calendarUrl.trim() : "";
    if (value) {
      let url;
      try { url = new URL(value); } catch { /* Report a consistent validation error below. */ }
      if (!url || !["http:", "https:"].includes(url.protocol) || value.length > 2000) {
        throw new Error("Enter a valid calendar URL starting with http:// or https://.");
      }
    }
    result.calendarUrl = value || null;
  }
  if (input.appointmentContact !== undefined) {
    const value = typeof input.appointmentContact === "string" ? input.appointmentContact.trim() : "";
    if (value.length > 300) throw new Error("Use up to 300 characters for appointment contact details.");
    result.appointmentContact = value || null;
  }
  if (input.additionalCommunities !== undefined) {
    const raw = typeof input.additionalCommunities === "string"
      ? input.additionalCommunities.split(",") : input.additionalCommunities;
    if (!Array.isArray(raw)) throw new Error("Enter additional communities separated by commas.");
    const communities = new Map();
    for (const value of raw) {
      if (typeof value !== "string") throw new Error("Enter valid community names.");
      if (!value.trim()) continue;
      const city = normalizeCityInput(value);
      if (city.error) throw new Error(city.error);
      if (!communities.has(city.slug)) communities.set(city.slug, city.name);
    }
    if (communities.size > 20) throw new Error("Enter up to 20 additional communities.");
    result.additionalCommunities = [...communities.values()];
    result.additionalCommunitySlugs = [...communities.keys()];
  }
  return result;
}

export function getBusinessCityWhere(location) {
  const cityOnly = location.replace(/,?\s+(?:TX|Texas)$/i, "").trim();
  const slug = normalizeCityInput(cityOnly).slug || cityOnly.toLowerCase().replace(/\s+/g, "-");
  return { OR: [
    { city: { OR: [{ slug }, { name: { mode: "insensitive", contains: cityOnly } }] } },
    { additionalCommunitySlugs: { has: slug } },
  ] };
}
