import { Suspense } from "react";

import EventsResults from "./EventsResults";
import { getCurrentUser, getDashboardPath } from "@/lib/auth/session";
import { getEventsPageData } from "@/lib/events";

export const metadata = {
  title: "Happenings Results | Texas Localist",
  description: "Browse upcoming Texas happenings inside the Texas Localist compact calendar.",
};

export default async function EventResultsPage({ searchParams }) {
  const params = await searchParams;
  const filters = {
    query: params?.q ?? "",
    location: params?.loc ?? "",
    category: params?.category ?? "",
    date: params?.date ?? "",
    sort: params?.sort ?? "upcoming",
    business: params?.business ?? "",
    saved: params?.saved === "1",
  };
  const user = await getCurrentUser().catch(() => null);
  const data = await getEventsPageData(filters, { userId: user?.id });

  return (
    <Suspense fallback={null}>
      <EventsResults
        events={data.filteredEvents}
        allEvents={data.allEvents}
        cities={data.cities}
        categories={data.categories}
        isLoggedIn={Boolean(user)}
        dashboardPath={user ? getDashboardPath(user.role) : "/dashboard"}
      />
    </Suspense>
  );
}
