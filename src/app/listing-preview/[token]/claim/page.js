import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getContactPreview } from "@/lib/business-prospects";
import ClaimForm from "./ClaimForm";
import styles from "../preview.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "Activate your business | TX Localist", robots: { index: false, follow: false } };
export default async function ClaimPage({ params }) {
  const { token } = await params;
  const preview = await getContactPreview(token);
  if (!preview) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/signup?intent=owner&next=${encodeURIComponent(`/listing-preview/${token}/claim`)}`);
  const otherOwner = preview.claimedAt && preview.claimedById !== user.id;
  return <main className={styles.claimPage}>
    <Link href={`/listing-preview/${token}`}>Back to your preview</Link>
    <h1>{preview.business.name}</h1>
    {otherOwner ? <p>This business has already been claimed. Sign in with its owner account or contact support.</p> : preview.activatedAt ? <><p>This listing is already attached to your account.</p><Link className={styles.cta} href="/dashboard/businesses">Manage your listing</Link></> : <>
      <p>Confirm this is your business. We’ll add the listing to your account and activate it when your membership is confirmed. Existing eligible members can activate immediately.</p>
      <ClaimForm token={token} hasClaim={Boolean(preview.claimedAt)} />
    </>}
  </main>;
}
