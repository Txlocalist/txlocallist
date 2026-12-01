import { getPublicBusinessWhere } from "@/lib/listing-visibility";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { getBusinessHoursDisplayRows } from "@/lib/business-hours";
import { isMissingPrismaTableError } from "@/lib/prisma-errors";
import { getFeatures } from "@/lib/tiers";
import { getActiveOfferWhere, getOfferDateKey } from "@/lib/business-offers";
import { Navbar, Footer } from "@/components";
import BusinessListing from "@/components/BusinessListing/BusinessListing";
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const business = await prisma.business.findFirst({
    where: {
      slug,
      ...getPublicBusinessWhere(),
    },
    select: { name: true, description: true, city: { select: { name: true } } },
  });
  if (!business) return { title: "Business not found" };
  return {
    title: `${business.name} in ${business.city.name} | Texas Localist`,
    description: business.description,
    openGraph: { title: business.name, description: business.description, type: "website" },
  };
}

// This page renders request-specific save and like state from the session cookie.
// Keep the route dynamic so new slugs and ISR revalidation never switch a static
// render to a cookie-backed dynamic render at runtime.
export const dynamic = "force-dynamic";

function parseHiringRoles(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((role) => role?.toString().trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export default async function BusinessDetailPage({ params }) {
  const { slug } = await params;

  const user = await getCurrentUser().catch(() => null);
  const offerToday = getOfferDateKey();

  const coreBusiness = await prisma.business.findFirst({
    where: {
      slug,
      ...getPublicBusinessWhere(),
    },
    include: {
      city:        { select: { id: true, name: true, slug: true } },
      plan:        { select: { slug: true, features: true } },
      photos:      { orderBy: { order: "asc" } },
      offers:      { where: getActiveOfferWhere(offerToday), orderBy: { order: "asc" } },
      categories:  { select: { category: { select: { id: true, name: true, slug: true } } } },
      tags:        { select: { tag: { select: { id: true, name: true, slug: true } } } },
    },
  });

  if (!coreBusiness || coreBusiness.status !== "ACTIVE") notFound();

  const [socialLinks, jobs] = await Promise.all([
    prisma.socialLink.findMany({
      where: { businessId: coreBusiness.id },
      orderBy: { order: "asc" },
    }).catch((error) => {
      if (!isMissingPrismaTableError(error)) throw error;
      console.error("[business-detail] SocialLink table is unavailable; hiding social links.");
      return [];
    }),
    prisma.job.findMany({
      where: { businessId: coreBusiness.id, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      take: 5,
    }).catch((error) => {
      if (!isMissingPrismaTableError(error)) throw error;
      console.error("[business-detail] Job table is unavailable; hiding jobs.");
      return [];
    }),
  ]);
  const business = { ...coreBusiness, socialLinks, jobs };

  let businessHours = [];
  try {
    businessHours = await prisma.businessHours.findMany({
      where: { businessId: business.id },
      orderBy: { dayOfWeek: "asc" },
    });
  } catch (error) {
    if (!isMissingPrismaTableError(error)) {
      throw error;
    }
  }

  const [favoritesCount, userFavorite] = await Promise.all([
    prisma.favorite.count({ where: { businessId: business.id } }),
    user
      ? prisma.favorite.findUnique({
          where: { userId_businessId: { userId: user.id, businessId: business.id } },
        })
      : Promise.resolve(null),
  ]);

  let likesCount = 0;
  let isLiked = false;
  try {
    const [engagementCounts, userLike] = await Promise.all([
      prisma.business.findUnique({
        where: { id: business.id },
        select: { _count: { select: { likes: true } } },
      }),
      user
        ? prisma.like.findUnique({
            where: { userId_businessId: { userId: user.id, businessId: business.id } },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    likesCount = engagementCounts?._count.likes ?? 0;
    isLiked = Boolean(userLike);
  } catch (error) {
    if (!isMissingPrismaTableError(error)) {
      throw error;
    }
  }
  const isSaved = !!userFavorite;

  return <><Navbar /><BusinessListing business={business} user={user} features={getFeatures(business.plan?.slug ?? "free")} hoursRows={getBusinessHoursDisplayRows(businessHours)} hiringRoles={parseHiringRoles(business.hiringRoles)} offerToday={offerToday} favoritesCount={favoritesCount} isSaved={isSaved} likesCount={likesCount} isLiked={isLiked} /><Footer /></>;
}
