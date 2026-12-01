export const PLATFORM_BUSINESS_ID = "cmu1ra0q6000005l5r2uj52om";

export function getBusinessHappeningsHref(businessId) {
  return businessId && businessId !== PLATFORM_BUSINESS_ID
    ? `/events/results?business=${encodeURIComponent(businessId)}` : null;
}
