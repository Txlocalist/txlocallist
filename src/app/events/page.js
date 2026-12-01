import { redirect } from "next/navigation";

export const metadata = {
  title: "Happenings | Texas Localist",
  description: "Discover upcoming Texas happenings.",
};

export default async function EventsPage({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item != null) query.append(key, String(item));
    }
  }
  redirect(`/events/results${query.size ? `?${query}` : ""}`);
}
