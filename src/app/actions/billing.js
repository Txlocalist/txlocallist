"use server";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { currentSetupId, findSetupListing } from "@/lib/owner-setup";
import { getAccountAccess } from "@/lib/account-access";
import {
  createStripeCheckoutSession,
  createStripePortalSession,
  getBillingPath,
} from "@/lib/billing";
import { isMissingPrismaTableError } from "@/lib/prisma-errors";
import { prisma } from "@/lib/prisma";

function redirectToBilling(params = {}) {
  redirect(getBillingPath(params));
}

async function requireBillingUserContext() {
  const sessionUser = await requireUser();

  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      stripeCustomerId: true,
      deletedAt: true,
    },
  }).catch((error) => {
    if (isMissingPrismaTableError(error)) {
      redirectToBilling({ error: "schema_update_required" });
    }

    throw error;
  });

  if (!user || user.deletedAt) {
    redirect("/login");
  }

  return user;
}

export async function createCheckoutSessionAction(formData) {
  const user = await requireBillingUserContext();
  const planId = formData.get("planId")?.toString().trim();

  const setupId = formData.get("setupId")?.toString();
  if (setupId) {
    const listing = await findSetupListing(user.id, setupId);
    if (!listing || (setupId !== await currentSetupId(user.id) && !listing.importedProspect)) redirect("/dashboard/get-started");
    if (listing.status !== "DRAFT") redirect("/dashboard/get-started?listing=" + encodeURIComponent(setupId));
  }
  function checkoutError(params) {
    if (setupId) redirect("/dashboard/get-started?" + new URLSearchParams({ listing: setupId, ...params }));
    redirectToBilling(params);
  }
  if (!planId) {
    checkoutError({ error: "missing_selection" });
  }

  const [billingState, plan] = await Promise.all([
    getAccountAccess(user.id),
    prisma.plan.findUnique({
      where: { id: planId },
    }),
  ]).catch((error) => {
    if (isMissingPrismaTableError(error)) {
      checkoutError({ error: "schema_update_required" });
    }

    throw error;
  });

  if (!plan || plan.slug !== "starter") {
    checkoutError({ error: "invalid_plan" });
  }

  if (!billingState) {
    redirect("/login");
  }

  if (setupId && billingState.hasCreatorAccess) redirect("/dashboard/get-started?listing=" + encodeURIComponent(setupId));
  if (!billingState.canStartCheckout) {
    checkoutError({ error: "manage_existing_subscription" });
  }

  try {
    const session = await createStripeCheckoutSession({
      user,
      plan,
      setupId,
      offerCode: formData.get("offerCode")?.toString() || "",
    });

    if (!session.url) {
      throw new Error("Stripe Checkout did not return a redirect URL.");
    }

    redirect(session.url);
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }

    if (error?.code === "MEMBERSHIP_OFFER_INVALID") {
      checkoutError({ error: "offer_invalid", offerMessage: error.message });
    }
    if (error?.code === "BILLING_MUTATION_IN_PROGRESS") {
      checkoutError({ error: "billing_change_in_progress" });
    }
    console.error("[billing] checkout session failed:", error);
    checkoutError({ error: "checkout_unavailable" });
  }
}

export async function createBillingPortalSessionAction(formData) {
  const user = await requireBillingUserContext();
  const access = await getAccountAccess(user.id).catch((error) => {
    if (isMissingPrismaTableError(error)) {
      redirectToBilling({ error: "schema_update_required" });
    }
    throw error;
  });
  if (!access?.canOpenPortal) {
    redirectToBilling({ error: "portal_unavailable" });
  }
  const businessId = formData.get("businessId")?.toString().trim();

  if (businessId) {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: {
        ownerId: true,
      },
    }).catch((error) => {
      if (isMissingPrismaTableError(error)) {
        redirectToBilling({ error: "schema_update_required" });
      }

      throw error;
    });

    if (!business || business.ownerId !== user.id) {
      redirectToBilling({ error: "listing_not_found" });
    }
  }

  try {
    const session = await createStripePortalSession({ user });

    if (!session.url) {
      throw new Error("Stripe Billing Portal did not return a redirect URL.");
    }

    redirect(session.url);
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }

    if (error?.code === "BILLING_MUTATION_IN_PROGRESS") {
      redirectToBilling({ error: "billing_change_in_progress" });
    }
    console.error("[billing] portal session failed:", error);
    redirectToBilling({ error: "portal_unavailable" });
  }
}
