import { redirect } from "next/navigation";
import { DashboardLayout } from "../../DashboardShell";
import { CreateBusinessForm } from "./CreateBusinessForm";
import styles from "../../dashboard.module.css";
import { getAccountAccess } from "@/lib/account-access";
import { isEventCategoryTagName } from "@/lib/event-categories.mjs";
import { prisma } from "@/lib/prisma";
import { getSelectableCities } from "@/lib/cities.server";
import { getCurrentSession } from "@/lib/auth/session";
import { isMissingPrismaTableError, phase3SchemaMessage } from "@/lib/prisma-errors";

/**
 * New business creation page.
 */
export default async function NewBusinessPage() {
  const session = await getCurrentSession();

  if (!session || !session.user) {
    redirect("/login");
  }

  const user = session.user;

  let billingState = null;

  try {
    billingState = await getAccountAccess(user.id);
  } catch (error) {
    if (!isMissingPrismaTableError(error)) {
      throw error;
    }
  }

  if (!billingState?.hasCreatorAccess) {
    redirect("/dashboard/get-started");
  }

  let cities = [];
  let categories = [];
  let tags = [];
  let schemaNotice = null;

  try {
    const [availableCities, availableCategories, availableTags] = await Promise.all([
      getSelectableCities(),
      prisma.category.findMany({ orderBy: { name: "asc" } }),
      prisma.tag.findMany({ orderBy: { name: "asc" } }),
    ]);
    cities = availableCities;
    categories = availableCategories;
    tags = availableTags.filter((tag) => !isEventCategoryTagName(tag.name));
  } catch (error) {
    if (!isMissingPrismaTableError(error)) {
      throw error;
    }

    schemaNotice = phase3SchemaMessage;
  }

  return (
    <DashboardLayout activeTab="businesses-create">
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Create a New Listing</h1>
          <p className={styles.pageSubtitle}>
            Add your business to the TX Localist directory
          </p>
        </div>
      </div>

      {schemaNotice ? (
        <div className={styles.card}>
          <div className={styles.emptyState}>
            <h2 className={styles.emptyStateTitle}>Form Not Ready Yet</h2>
            <p className={styles.emptyStateDescription}>
              {schemaNotice} Once the database is updated, the city, category, and tag options will appear here.
            </p>
          </div>
        </div>
      ) : (
        <CreateBusinessForm cities={cities} categories={categories} tags={tags} />
      )}
    </DashboardLayout>
  );
}
