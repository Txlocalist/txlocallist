import MembershipPromotionControl, { NewMembershipPromotion } from "./MembershipPromotionControl";
import { prisma } from "@/lib/prisma";
import { AdminShell } from "../AdminShell";
import { requireAdmin } from "@/lib/auth/session";
import { StaffCreateForm } from "../StaffCreateForm";
import styles from "@/app/dashboard/dashboard.module.css";

export default async function AdminSettingsPage() {
  await requireAdmin();
  const [promotions, plan] = await Promise.all([
    prisma.membershipPromotion.findMany({ where: { archived: false }, orderBy: { code: "asc" } }),
    prisma.plan.findUnique({ where: { slug: "starter" }, select: { priceCents: true } }),
  ]);

  return (
    <AdminShell activeTab="settings">
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Admin Tools</h1>
          <p className={styles.pageSubtitle}>Manage membership coupons and staff accounts.</p>
        </div>
      </div>

      <p>These codes start a free subscription trial. Manage them here; Stripe shows the resulting trials under Subscriptions.</p>
      {promotions.map((promotion) => <section key={promotion.code} className={styles.card} style={{ marginBottom: "2rem" }}>
        <MembershipPromotionControl code={promotion.code} trialDays={promotion.trialDays} enabled={promotion.enabled} monthlyPriceCents={plan?.priceCents} />
      </section>)}
      <section className={styles.card} style={{ marginBottom: "2rem" }}>
        <NewMembershipPromotion monthlyPriceCents={plan?.priceCents} />
      </section>

      <div className={styles.card} style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontFamily: "var(--font-display), cursive", color: "var(--retro-brown)", marginTop: 0 }}>
          Create Staff Account
        </h2>
        <p style={{ color: "var(--muted)", marginBottom: "1.5rem", fontSize: "0.95rem" }}>
          Create a Manager by default, or choose Admin for full platform control. These credentials bypass public signup.
        </p>
        <StaffCreateForm />
      </div>

      <div className={styles.card} style={{ borderLeft: "4px solid var(--retro-red)" }}>
        <h2 style={{ fontFamily: "var(--font-display), cursive", color: "var(--retro-red)", marginTop: 0 }}>
          Danger Zone
        </h2>
        <p style={{ color: "var(--muted)", fontSize: "0.95rem" }}>
          Destructive operations will be added here in a future phase (bulk archive, data exports, etc.).
        </p>
      </div>
    </AdminShell>
  );
}
