import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { DashboardLayout } from "../DashboardShell";
import { getCurrentUser } from "@/lib/auth/session";
import { getAccountAccess } from "@/lib/account-access";
import { getSelectableCities } from "@/lib/cities.server";
import { prisma } from "@/lib/prisma";
import { findSetupListing, currentSetupId } from "@/lib/owner-setup";
import MembershipCheckoutForm from "../billing/MembershipCheckoutForm";
import DetailsForm from "./DetailsForm";
import { activateSetupClaim, submitSetupListing } from "./actions";
import styles from "./setup.module.css";

export default async function OwnerSetupPage({ searchParams }) {
  const params = await searchParams;
  const id = typeof params.listing === "string" ? params.listing : undefined;
  const user = await getCurrentUser();
  if (!user) {
    const next = "/dashboard/get-started" + (id ? "?listing=" + encodeURIComponent(id) : "");
    redirect("/signup?intent=owner&next=" + encodeURIComponent(next));
  }
  const [listing, access] = await Promise.all([findSetupListing(user.id, id), getAccountAccess(user.id)]);
  if (id && (!listing || (id !== await currentSetupId(user.id) && !listing.importedProspect))) notFound();
  if (!id) {
    const claims = await prisma.business.findMany({
      where: { ownerId: user.id, deletedAt: null, status: "DRAFT", importedProspect: { isNot: null } },
      select: { id: true, name: true }, orderBy: { createdAt: "desc" },
    });
    if (claims.length === 1 && !listing) redirect("/dashboard/get-started?listing=" + encodeURIComponent(claims[0].id));
    if (claims.length) return <DashboardLayout activeTab="owner-setup"><section className={styles.panel}>
      <h1>Continue your business setup</h1><ul>{[...claims, ...(listing ? [listing] : [])].map(b =>
        <li key={b.id}><Link href={"/dashboard/get-started?listing=" + encodeURIComponent(b.id)}>{b.name}</Link></li>)}</ul>
    </section></DashboardLayout>;
  }
  const details = !listing || (!listing.importedProspect && listing.status === "DRAFT" && params.edit === "1");
  let heading, content;
  if (details) {
    heading = "Add your business details";
    content = <DetailsForm listing={listing} cities={await getSelectableCities()} />;
  } else if (listing.status === "PENDING") {
    heading = "Listing submitted for review";
    content = <p>{listing.name} is waiting for approval. You can follow its status in <Link href="/dashboard/businesses">My Businesses</Link>.</p>;
  } else if (listing.status === "ACTIVE") {
    heading = "Your listing is live";
    content = <p><Link href={"/business/" + listing.slug}>View {listing.name}</Link></p>;
  } else if (listing.status !== "DRAFT") {
    heading = "Check your listing status";
    content = <Link href="/dashboard/businesses">Manage your businesses</Link>;
  } else if (!access?.hasCreatorAccess) {
    const plan = await prisma.plan.findUnique({ where: { slug: "starter" } });
    heading = "Set up your membership";
    content = <><p>Your details for <strong>{listing.name}</strong> in {listing.city.name} are saved.</p>
      {params.error && <p role="alert">{params.error === "offer_invalid" ? "Check your offer code and try again." :
        params.error === "billing_change_in_progress" ? "A billing change is in progress. Resume with the same offer code or check Billing." :
        "Checkout is unavailable. Your details are saved. Check Billing or try again."}</p>}
      {params.canceled && <p role="status">Checkout was canceled. You can continue here when you’re ready.</p>}
      {params.processing && <p role="status">Payment confirmation is pending. Refresh this page to check your membership.</p>}
      {!params.processing && access?.canStartCheckout && plan?.stripePriceId
        ? <MembershipCheckoutForm plan={plan} setupId={listing.id} label={`Continue to checkout · $${(plan.priceCents / 100).toFixed(2)}/month`} />
        : <Link href="/dashboard/billing">View membership status</Link>}
      {!listing.importedProspect && <p><Link href={"/dashboard/get-started?edit=1&listing=" + encodeURIComponent(listing.id)}>Edit business details</Link></p>}</>;
  } else if (listing.importedProspect) {
    heading = "Your claimed listing";
    content = <><p>Your membership is ready. Activate {listing.name} to publish your claimed listing.</p>
      <form action={activateSetupClaim}><input type="hidden" name="listing" value={listing.id} />
        <button className={styles.submit}>Activate claimed listing</button></form></>;
  } else {
    heading = "Review and submit";
    content = <><h2>{listing.name}</h2><p>{listing.description}</p><p>{[listing.address, listing.city.name, listing.phone, listing.website].filter(Boolean).join(" · ")}</p>
      <p><Link href={"/dashboard/get-started?edit=1&listing=" + encodeURIComponent(listing.id)}>Edit business details</Link></p><form action={submitSetupListing}><button className={styles.submit}>Submit listing for approval</button></form></>;
  }
  return <DashboardLayout activeTab="owner-setup"><section className={styles.panel}><h1>{heading}</h1>{content}</section></DashboardLayout>;
}
