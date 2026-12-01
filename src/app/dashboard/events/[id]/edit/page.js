import { formatInTimeZone } from "date-fns-tz";
import { notFound, redirect } from "next/navigation";

import { getCurrentSession } from "@/lib/auth/session";
import { getAccountAccess, isStaffRole } from "@/lib/account-access";
import {
  fromEventCategoryTagName,
  isEventCategoryTagName,
} from "@/lib/event-categories.mjs";
import { prisma } from "@/lib/prisma";
import { getSelectableCities } from "@/lib/cities.server";
import { getEventCategoryOptions, getEventTagOptions } from "@/lib/categories.server";
import { getRecurrenceUntilInput } from "@/lib/event-recurrence";

import { DashboardLayout } from "../../../DashboardShell";
import styles from "../../../dashboard.module.css";
import { CreateEventForm } from "../../new/CreateEventForm";

export const metadata = {
  title: "Edit Event | TX Localist",
};

export default async function EditEventPage({ params }) {
  const { id } = await params;
  const session = await getCurrentSession();
  if (!session?.user) redirect(`/login?next=${encodeURIComponent(`/dashboard/events/${id}/edit`)}`);

  const [event, businesses, access, cities, categories, tagOptions] = await Promise.all([
    prisma.event.findUnique({
      where: { id },
      include: { tags: { select: { name: true } }, business: { select: { id: true, name: true } } },
    }),
    prisma.business.findMany({
      where: { ownerId: session.user.id, status: "ACTIVE", deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getAccountAccess(session.user.id),
    getSelectableCities(),
    getEventCategoryOptions(),
    getEventTagOptions(),
  ]);

  if (!event || event.deletedAt || (event.creatorId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  if (["CANCELLED", "DENIED"].includes(event.status)) notFound();
  if (["SUBSCRIPTION", "LEGACY"].includes(event.postingMethod) && !access?.hasCreatorAccess) redirect("/dashboard/billing");

  const category = event.tags
    .map((tag) => fromEventCategoryTagName(tag.name))
    .find(Boolean) ?? "Other";
  const categoryIds = [...new Set([
    event.categoryId,
    ...event.tags.map((tag) => {
      const name = fromEventCategoryTagName(tag.name);
      return name ? categories.find((item) => item.name.toLowerCase() === name.toLowerCase())?.id : null;
    }),
  ].filter(Boolean))];
  const optionalTags = event.tags
    .filter((tag) => !isEventCategoryTagName(tag.name))
    .map((tag) => tag.name)
    .join(", ");
  const timezone = event.timezone || "America/Chicago";
  const initialEvent = {
    id: event.id,
    title: event.title,
    description: event.description,
    imageUrl: event.imageUrl,
    category,
    categoryId: event.categoryId ?? categories.find((item) => item.name === category)?.id ?? "",
    categoryIds,
    addressName: event.addressName,
    address: event.address,
    city: event.city,
    state: event.state,
    country: event.country,
    zipCode: event.zipCode,
    businessId: event.businessId,
    timezone,
    eventUrl: event.eventUrl,
    startDate: event.startDate
      ? formatInTimeZone(event.startDate, timezone, "yyyy-MM-dd'T'HH:mm")
      : "",
    endDate: event.endDate
      ? formatInTimeZone(event.endDate, timezone, "yyyy-MM-dd'T'HH:mm")
      : "",
    tags: optionalTags,
    recurrence: event.recurrence,
    recurrenceUntil: getRecurrenceUntilInput(event),
    postingMethod: event.postingMethod,
  };

  return (
    <DashboardLayout activeTab="events-live">
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Edit Happening</h1>
          <p className={styles.pageSubtitle}>
            Update your happening’s details and cover photo. Published happenings stay live when you save.
          </p>
        </div>
      </div>

      <div className={styles.card}>
        <CreateEventForm
          businesses={event.business && !businesses.some((business) => business.id === event.business.id) ? [event.business, ...businesses] : businesses}
          cities={cities}
          categories={categories}
          tagOptions={tagOptions}
          initialEvent={initialEvent}
          mode="edit"
          hasMembership={Boolean(access?.hasMembershipAccess)}
          isStaff={isStaffRole(session.user.role)}
        />
      </div>
    </DashboardLayout>
  );
}
