import ResultsSort from "@/components/ResultsSort/ResultsSort";
import DeleteApplicationButton from "./DeleteApplicationButton";
import { resultOrderBy, sortResults } from "@/lib/results-sort";
import { redirect } from "next/navigation";
import Link from "next/link";

import { DashboardLayout } from "../DashboardShell";
import styles from "../dashboard.module.css";
import { getAccountAccess } from "@/lib/account-access";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { isMissingPrismaTableError, phase3SchemaMessage } from "@/lib/prisma-errors";

export default async function ApplicationsPage({ searchParams }) {
  const params = await searchParams;
  const session = await getCurrentSession();

  if (!session || !session.user) {
    const applicationId = typeof params?.application === "string" ? params.application : "";
    const nextPath = applicationId
      ? `/dashboard/applications?application=${encodeURIComponent(applicationId)}#application-${encodeURIComponent(applicationId)}`
      : "/dashboard/applications";
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  const user = session.user;
  const billingState = await getAccountAccess(user.id).catch(() => null);
  const canAccessCreatorTools = Boolean(billingState?.hasCreatorAccess);

  if (!canAccessCreatorTools) {
    redirect("/dashboard");
  }

  let applications = [];
  let schemaNotice = null;

  try {
    applications = await prisma.businessApplication.findMany({
      where:
        user.role === "ADMIN"
          ? undefined
          : {
              business: {
                ownerId: user.id,
              },
            },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            ownerId: true,
          },
        },
      },
      orderBy: resultOrderBy(params?.sort, { name: "firstName" }),
    });
  } catch (error) {
    if (!isMissingPrismaTableError(error)) {
      throw error;
    }
    schemaNotice = phase3SchemaMessage;
  }

  return (
    <DashboardLayout activeTab="applications">
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Applications</h1>
          <p className={styles.pageSubtitle}>
            Review candidates who applied to your hiring listings.
          </p>
        </div>
      </div>

      <ResultsSort />
      {schemaNotice && (
        <div className={styles.card}>
          <div className={styles.emptyState}>
            <h2 className={styles.emptyStateTitle}>Applications Unavailable</h2>
            <p className={styles.emptyStateDescription}>
              {schemaNotice} Apply the Prisma schema update and this page will populate normally.
            </p>
          </div>
        </div>
      )}

      {!schemaNotice &&
        (applications.length === 0 ? (
          <div className={styles.emptyState}>
            <h3 className={styles.emptyStateTitle}>No applications yet</h3>
            <p className={styles.emptyStateDescription}>
              When people apply through your listing pages, they will appear here.
            </p>
            <Link href="/dashboard/businesses" className={styles.emptyStateAction}>
              Manage Listings
            </Link>
          </div>
        ) : (
          <div className={styles.businessesTable}>
            <div className={styles.tableHeader}>
              <div className={styles.tableCol} style={{ flex: 2 }}>
                Applicant
              </div>
              <div className={styles.tableCol} style={{ flex: 1.2 }}>
                Role
              </div>
              <div className={styles.tableCol} style={{ flex: 1.6 }}>
                Listing
              </div>
              <div className={styles.tableCol} style={{ flex: 1 }}>
                Submitted
              </div>
              <div className={styles.tableCol} style={{ flex: 1.2 }}>
                Resume
              </div>
            </div>

            <div className={styles.tableBody}>
              {sortResults(applications, params?.sort, { name: (item) => `${item.firstName} ${item.lastName}` }).map((application) => (
                <div key={application.id} id={`application-${application.id}`} className={styles.tableRow}>
                  <div className={styles.tableCol} style={{ flex: 2 }}>
                    <div>
                      <p className={styles.businessName}>
                        {application.firstName} {application.lastName}
                      </p>
                      <p className={styles.businessMeta}>{application.email}</p>
                    </div>
                  </div>

                  <div className={styles.tableCol} style={{ flex: 1.2 }}>
                    <span className={styles.planBadge}>{application.role}</span>
                  </div>

                  <div className={styles.tableCol} style={{ flex: 1.6 }}>
                    <div>
                      <p className={styles.businessName}>{application.business.name}</p>
                      <p className={styles.businessMeta}>/{application.business.slug}</p>
                    </div>
                  </div>

                  <div className={styles.tableCol} style={{ flex: 1 }}>
                    <span className={styles.businessMeta}>
                      {new Intl.DateTimeFormat("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      }).format(new Date(application.createdAt))}
                    </span>
                  </div>

                  <div className={styles.tableCol} style={{ flex: 1.2, flexDirection: "column", alignItems: "flex-start", gap: "0.5rem", minWidth: 0 }}>
                    {application.resumeUrl?.trim() ? (
                      <a
                        href={`/api/dashboard/applications/${application.id}/resume`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.actionButton}
                      >
                        View Resume
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="No resume was submitted"
                        className={styles.actionButton}
                      >
                        View Resume
                      </button>
                    )}
                    <DeleteApplicationButton id={application.id} name={`${application.firstName} ${application.lastName}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
    </DashboardLayout>
  );
}
