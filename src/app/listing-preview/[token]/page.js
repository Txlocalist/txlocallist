import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getContactPreview } from "@/lib/business-prospects";
import BusinessListing from "@/components/BusinessListing/BusinessListing";
import { Navbar, Footer } from "@/components";
import { getFeatures } from "@/lib/tiers";
import { getProspectPreviewCover } from "@/lib/prospect-preview-cover";
import VisitTracker from "./VisitTracker";
import PreviewNotice from "./PreviewNotice";
import styles from "./preview.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "Your business preview | TX Localist", robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };
export default async function ListingPreview({ params }) {
  const { token } = await params;
  const [preview, user] = await Promise.all([getContactPreview(token), getCurrentUser().catch(() => null)]);
  if (!preview) notFound();
  const tracker = <VisitTracker token={token} liveUrl={preview.liveUrl} staff={["ADMIN", "MANAGER"].includes(user?.role)} />;
  if (preview.activatedAt) return <main className={styles.unavailable}>{tracker}<h1>{preview.liveUrl ? "Your listing is live" : "This listing is currently unavailable"}</h1>{preview.liveUrl ? <Link href={preview.liveUrl}>View business listing</Link> : <p>The business is already claimed. Its owner can manage it from their dashboard.</p>}</main>;
  const cover = await getProspectPreviewCover(preview.prospectId, preview.business.categories[0]?.category.name);
  const mine = user && preview.claimedById === user.id;
  const claimed = preview.claimedAt && !mine;
  const claimPath = `/listing-preview/${token}/claim`;
  const href = user ? claimPath : `/signup?intent=owner&next=${encodeURIComponent(claimPath)}`;
  return <><Navbar />{tracker}<BusinessListing business={preview.business} features={getFeatures("starter")} preview previewCover={cover}>
    <PreviewNotice href={claimed ? claimPath : href} mine={mine} claimed={claimed} />
  </BusinessListing><Footer /></>;
}
