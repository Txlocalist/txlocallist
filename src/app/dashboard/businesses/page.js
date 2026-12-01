import DeleteListingButton from "@/components/DeleteListingButton/DeleteListingButton";
import ResultsSort from "@/components/ResultsSort/ResultsSort";
import { resultOrderBy } from "@/lib/results-sort";
import { redirect } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "../DashboardShell";
import styles from "../dashboard.module.css";
import { getAccountAccess } from "@/lib/account-access";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { isMissingPrismaTableError, phase3SchemaMessage } from "@/lib/prisma-errors";
import { publishBusinessFormAction } from "@/app/actions/businesses";

/**
 * Dashboard businesses list page.
 * Shows all user listings with filtering and actions.
 */
export default async function BusinessesPage({ searchParams }) {
  const session = await getCurrentSession();

  if (!session || !session.user) {
    redirect("/login");
  }

  const user = session.user;
  const billingState = await getAccountAccess(user.id).catch(() => null);
  const canCreateListing = Boolean(billingState?.hasCreatorAccess);

  // Next.js 16: searchParams is a Promise
  const params = await searchParams;
  // Get status filter from query params (ACTIVE, DRAFT, PENDING, DENIED, PAUSED, ARCHIVED)
  const statusFilter = params?.status || null;
  const created = params?.created === "1";
  const submitted = params?.submitted === "1";

  // Fetch businesses
  const where = { ownerId: user.id, deletedAt: null, status: { not: "ARCHIVED" } };
  if (statusFilter && ["ACTIVE", "DRAFT", "PENDING", "DENIED", "PAUSED", "SUSPENDED"].includes(statusFilter)) {
    where.status = statusFilter;
  }

  let businesses = [];
  let allBusinesses = [];
  let schemaNotice = null;

  try {
    businesses = await prisma.business.findMany({
      where,
      include: {
        city: true,
        plan: true,
        subscription: true,
        importedProspect: { select: { activatedAt: true, contacts: { take: 1, select: { id: true } } } },
      },
      orderBy: resultOrderBy(params?.sort, { name: "sortName" }),
    });

    allBusinesses = await prisma.business.findMany({
      where: { ownerId: user.id, deletedAt: null, status: { not: "ARCHIVED" } },
    });
  } catch (error) {
    if (!isMissingPrismaTableError(error)) {
      throw error;
    }

    schemaNotice = phase3SchemaMessage;
  }

  const statusCounts = {
    ACTIVE: allBusinesses.filter((b) => b.status === "ACTIVE").length,
    DRAFT: allBusinesses.filter((b) => b.status === "DRAFT").length,
    PENDING: allBusinesses.filter((b) => b.status === "PENDING").length,
    DENIED: allBusinesses.filter((b) => b.status === "DENIED").length,
    PAUSED: allBusinesses.filter((b) => b.status === "PAUSED").length,
    ARCHIVED: allBusinesses.filter((b) => b.status === "ARCHIVED").length,
  };

  const statuses = [
    { id: null, label: "All", count: allBusinesses.length },
    { id: "ACTIVE", label: "Active", count: statusCounts.ACTIVE },
    { id: "DRAFT", label: "Draft", count: statusCounts.DRAFT },
    { id: "PENDING", label: "Pending", count: statusCounts.PENDING },
    { id: "DENIED", label: "Denied", count: statusCounts.DENIED },
    { id: "PAUSED", label: "Paused", count: statusCounts.PAUSED },

  ];

  return (
    <DashboardLayout activeTab="businesses-live">
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>My Businesses</h1>
          <p className={styles.pageSubtitle}>
            Manage all of the business listings connected to your account.
          </p>
        </div>
        <div className={styles.pageActions}>
          <Link
            href={canCreateListing ? "/dashboard/businesses/new" : "/dashboard/get-started"}
            className={styles.createButton}
          >
            {canCreateListing ? "+ Create Business" : "Business setup"}
          </Link>
        </div>
      </div>

      {created && (
        <div className={styles.successBanner}>
          Your business was saved as a draft. Submit it for review when you are ready.
        </div>
      )}

      {submitted && (
        <div className={styles.successBanner}>
          Your business was submitted for admin review and will go live after approval.
        </div>
      )}

      {schemaNotice && (
        <div className={styles.card}>
          <div className={styles.emptyState}>
            <h2 className={styles.emptyStateTitle}>Listings Unavailable</h2>
            <p className={styles.emptyStateDescription}>
              {schemaNotice} Apply the Prisma schema update and this page will populate normally.
            </p>
          </div>
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className={styles.filterTabs}>
        {statuses.map((status) => (
          <Link
            key={status.id || "all"}
            href={
              status.id
                ? `/dashboard/businesses?status=${status.id}&sort=${encodeURIComponent(params?.sort || "newest")}`
                : `/dashboard/businesses?sort=${encodeURIComponent(params?.sort || "newest")}`
            }
            className={`${styles.filterTab} ${
              statusFilter === status.id ? styles.filterTabActive : ""
            }`}
          >
            {status.label} <span className={styles.tabCount}>{status.count}</span>
          </Link>
        ))}
      </div>

      <ResultsSort />
      {!canCreateListing && <p role="status">Membership listings are suspended while your subscription is inactive. You can still delete them.</p>}
      {/* Businesses List */}
      {businesses.length > 0 ? (
        <div className={styles.businessesTable}>
          <div className={styles.tableHeader}>
            <div className={styles.tableCol} style={{ flex: 2 }}>
              Name
            </div>
            <div className={styles.tableCol} style={{ flex: 1 }}>
              City
            </div>
            <div className={styles.tableCol} style={{ flex: 1 }}>
              Plan
            </div>
            <div className={styles.tableCol} style={{ flex: 1 }}>
              Status
            </div>
            <div className={styles.tableCol} style={{ flex: 1 }}>
              Actions
            </div>
          </div>

          <div className={styles.tableBody}>
            {businesses.map((business) => (
              <div key={business.id} className={styles.tableRow}>
                <div className={styles.tableCol} style={{ flex: 2 }}>
                  <div>
                    <p className={styles.businessName}>{business.name}</p>
                    <p className={styles.businessMeta}>
                      {business.slug}
                    </p>
                    {business.status === "DRAFT" && business.importedProspect && !business.importedProspect.activatedAt && business.importedProspect.contacts.length > 0 ? <Link href={`/dashboard/get-started?listing=${business.id}`}>Awaiting subscription · Resume activation</Link> : null}
                  </div>
                </div>
                <div className={styles.tableCol} style={{ flex: 1 }}>
                  {business.city.name}
                </div>
                <div className={styles.tableCol} style={{ flex: 1 }}>
                  <span className={styles.planBadge}>
                    {business.plan?.name || "Free"}
                  </span>
                </div>
                <div className={styles.tableCol} style={{ flex: 1 }}>
                  <span className={styles[`status${!canCreateListing && business.status === "ACTIVE" ? "SUSPENDED" : business.status}`]}>
                    {!canCreateListing && business.status === "ACTIVE" ? "SUSPENDED — MEMBERSHIP" : business.status}
                  </span>
                </div>
                <div className={styles.tableCol} style={{ flex: 1 }}>
                  <div className={styles.actionButtons}>
                    {canCreateListing && (business.status === "DRAFT" || business.status === "DENIED") && (
                      <form action={publishBusinessFormAction}>
                        <input type="hidden" name="businessId" value={business.id} />
                        <button type="submit" className={styles.publishButton}>
                          Submit For Review
                        </button>
                      </form>
                    )}
                    {canCreateListing && <Link
                      href={`/dashboard/businesses/${business.id}/edit`}
                      className={styles.actionButton}
                    >
                      Edit
                    </Link>}
                    <DeleteListingButton id={business.id} name={business.name} kind="business" />
                    {canCreateListing && business.status === "ACTIVE" && (
                      <Link
                        href={`/business/${business.slug}`}
                        className={styles.actionButton}
                        target="_blank"
                      >
                        View
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className={styles.emptyState}>
          <h3 className={styles.emptyStateTitle}>
            {statusFilter ? "No listings with this status" : "No listings yet"}
          </h3>
          <p className={styles.emptyStateDescription}>
            {statusFilter
              ? "Try selecting a different status filter"
              : canCreateListing
                ? "Create your first listing to get started"
                : "Save your business details, then choose your membership."}
          </p>
          <Link
            href={canCreateListing ? "/dashboard/businesses/new" : "/dashboard/get-started"}
            className={styles.emptyStateAction}
          >
            {canCreateListing ? "Create Listing" : "Business setup"}
          </Link>
        </div>
      )}
    </DashboardLayout>
  );
}
