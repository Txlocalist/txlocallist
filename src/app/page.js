import LandingPageTemplate from "./LandingPageTemplate";
import { redirect } from "next/navigation";
import { getTopRatedLocals } from "@/lib/top-rated-locals";

// The home showcase is database-backed and must not be frozen at build time.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Texas Localist | What are you looking for?",
  description:
    "No pop-up ads. Just Texas.",
};

export default async function Home({ searchParams }) {
  const resolvedSearchParams = await searchParams;

  if (Object.keys(resolvedSearchParams || {}).length > 0) {
    redirect("/");
  }

  const topRatedLocals = await getTopRatedLocals();

  return <LandingPageTemplate homepageQuickLinks topRatedLocals={topRatedLocals} businessHeadingIntro="What are you" businessAccent="looking" businessUnderline="for?" />;
}
