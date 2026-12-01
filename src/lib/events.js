import { formatEventCityLabel, mergeEventCityLabels } from "@/lib/cities";
import { getPublicEventAccessWhere } from "@/lib/listing-visibility";
import { prisma } from "@/lib/prisma";
import { getEventCategoryOptions } from "@/lib/categories.server";
import { getEventOccurrences, getRecurrenceLabel, isRecurringEvent } from "@/lib/event-recurrence";
import { fromZonedTime } from "date-fns-tz";
import {
  isMissingPrismaTableError,
  isUnavailablePrismaRelationError,
} from "@/lib/prisma-errors";
import {
  fromEventCategoryTagName,
  isEventCategoryTagName,
} from "@/lib/event-categories.mjs";
import {
  formatEventDateKey,
  formatEventDateRange,
  formatEventTime,
  getEventLocalHour,
  getEventTimeZone,
  getInclusiveEventDateKeys,
  getPublicEventWhere,
  isEventPast,
} from "@/lib/event-dates";

export {
  formatEventDateKey,
  formatEventDateRange,
  formatEventTime,
  formatLongEventDate,
} from "@/lib/event-dates";

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function slugifyCategoryLabel(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function inferEventType(event) {
  if (event.category?.name) return event.category.name;
  const explicitCategory = (event.tags || [])
    .map((tag) => fromEventCategoryTagName(tag.name))
    .find(Boolean);

  if (explicitCategory) return explicitCategory;

  const text = [
    event.title,
    event.description,
    ...(event.tags || []).map((tag) => tag.name),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (text.includes("karaoke") || text.includes("karokee") || text.includes("music") || text.includes("concert") || text.includes("band") || text.includes("open mic")) return "Live Music";
  if (text.includes("market") || text.includes("yard sale") || text.includes("vendor") || text.includes("fair") || text.includes("makers")) return "Markets";
  if (text.includes("food") || text.includes("drink") || text.includes("pizza") || text.includes("beer") || text.includes("taco")) return "Food & Drink";
  if (text.includes("night") || text.includes("dj") || text.includes("dance")) return "Nightlife";
  if (text.includes("family") || text.includes("kids") || text.includes("park") || text.includes("responders")) return "Family";
  if (text.includes("outdoor") || text.includes("patio") || text.includes("trail")) return "Outdoor";

  return event.tags?.[0]?.name || "Community";
}

function formatCityLabel(city, state) {
  return formatEventCityLabel(city, state);
}

function parseDateKey(dateKey) {
  if (!dateKey || dateKey === "undated") return null;
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function keyFromLocalDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getTodayKey() {
  return formatEventDateKey(new Date());
}

function getDateWindowKeys(dateFilter) {
  const value = String(dateFilter || "").trim().toLowerCase();
  if (!value || value === "all" || value === "all-dates") return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Set([value]);
  }

  const today = parseDateKey(getTodayKey());
  if (!today) return null;

  if (value === "today" || value === "tonight") {
    return new Set([keyFromLocalDate(today)]);
  }

  if (value === "tomorrow") {
    return new Set([keyFromLocalDate(addDays(today, 1))]);
  }

  if (value === "next-7-days" || value === "next 7 days") {
    return new Set(
      Array.from({ length: 7 }, (_, index) => keyFromLocalDate(addDays(today, index)))
    );
  }

  if (value === "this-weekend" || value === "this weekend") {
    const day = today.getDay();
    const fridayOffset = day <= 5 ? 5 - day : -1;
    const friday = addDays(today, fridayOffset);
    return new Set([0, 1, 2].map((offset) => keyFromLocalDate(addDays(friday, offset))));
  }

  return null;
}

export function formatShortDateLabel(dateKey) {
  if (!dateKey || dateKey === "undated") return "Date TBD";
  const parsed = new Date(`${dateKey}T00:00:00`);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

function normalizeEvent(event, now = new Date()) {
  const recurring = isRecurringEvent(event);
  const occurrences = recurring ? getEventOccurrences(event, { now, limit: 54 }) : [];
  if (recurring && !occurrences.length) return null;
  const recurrenceLabel = getRecurrenceLabel(event);
  if (recurring) event = { ...event, ...occurrences[0] };
  const type = inferEventType(event);
  const timezone = getEventTimeZone(event);
  const nextDateKeys = getInclusiveEventDateKeys(
    event.startDate,
    event.endDate,
    timezone
  );
  const occurrenceDates = occurrences.map((occurrence) => ({
    startDate: occurrence.startDate.toISOString(),
    endDate: occurrence.endDate.toISOString(),
    dateKeys: getInclusiveEventDateKeys(occurrence.startDate, occurrence.endDate, timezone),
  }));
  const dateKeys = recurring ? unique(occurrenceDates.flatMap((item) => item.dateKeys)) : nextDateKeys;
  const rawTagNames = (event.tags || [])
    .map((tag) => tag.name)
    .filter((tagName) => !isEventCategoryTagName(tagName));
  const categoryNames = unique([type, ...(event.tags || []).map((tag) => fromEventCategoryTagName(tag.name))]);
  const tags = unique([...categoryNames, ...rawTagNames]).slice(0, 6);
  const categoryTags = categoryNames.map((name) => ({
    id: name === type ? event.category?.id : undefined,
    name,
    slug: name === type && event.category?.slug ? event.category.slug : slugifyCategoryLabel(name),
  }));

  return {
    id: event.id,
    businessId: event.businessId || event.business?.id || null,
    ...(event.creatorId ? { creatorId: event.creatorId } : {}),
    slug: event.id,
    title: event.title || "Untitled Event",
    description: event.description || "Local event details coming soon.",
    imageUrl: event.imageUrl || "",
    eventUrl: event.eventUrl || "",
    addressName: event.addressName || "",
    address: event.address || "",
    city: event.city || "",
    state: event.state || "",
    cityLabel: formatCityLabel(event.city, event.state),
    venue: event.addressName || event.address || event.business?.name || "Local Venue",
    business: event.business
      ? {
          id: event.businessId || event.business.id,
          name: event.business.name,
          slug: event.business.slug,
        }
      : null,
    categoryTags,
    tags,
    type,
    createdAt: event.createdAt?.toISOString() ?? null,
    startDate: event.startDate ? event.startDate.toISOString() : null,
    endDate: event.endDate ? event.endDate.toISOString() : null,
    timezone,
    recurrence: event.recurrence || "NONE",
    recurrenceUntil: event.recurrenceUntil?.toISOString() ?? null,
    recurrenceLabel,
    occurrences: occurrenceDates,
    dateKey: dateKeys[0] || "undated",
    dateKeys,
    dateRangeLabel: formatEventDateRange(event.startDate, event.endDate, timezone),
    shortDateRangeLabel: formatEventDateRange(event.startDate, event.endDate, timezone, {
      compact: true,
    }),
    timeLabel: formatEventTime(event.startDate, timezone),
    startHour: getEventLocalHour(event.startDate, timezone),
    isPast: isEventPast(event),
    likesCount: event._count?.likes ?? 0,
    isLiked: Boolean(event.likes?.length),
  };
}

export async function getPublishedEvents(userId = null) {
  const findEvents = ({ includeLikes, includeRecurrence, includeSoftDeletion, includeCategory }) => prisma.event.findMany({
    where: getPublicEventWhere(new Date(), { includeRecurrence, includeSoftDeletion }),
    orderBy: [{ startDate: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      businessId: true,
      title: true,
      createdAt: true,
      description: true,
      imageUrl: true,
      eventUrl: true,
      addressName: true,
      address: true,
      city: true,
      state: true,
      startDate: true,
      endDate: true,
      timezone: true,
      ...(includeRecurrence
        ? { recurrence: true, recurrenceUntil: true }
        : {}),
      tags: { select: { name: true, slug: true } },
      ...(includeCategory ? { category: { select: { id: true, name: true, slug: true } } } : {}),
      business: {
        select: {
          name: true,
          slug: true,
        },
      },
      ...(includeLikes
        ? {
            _count: { select: { likes: true } },
            ...(userId
              ? { likes: { where: { userId }, select: { id: true } } }
              : {}),
          }
        : {}),
    },
  });

  const profiles = [
    { includeLikes: true, includeRecurrence: true, includeSoftDeletion: true, includeCategory: true },
    { includeLikes: false, includeRecurrence: true, includeSoftDeletion: true, includeCategory: true },
    { includeLikes: false, includeRecurrence: true, includeSoftDeletion: true },
    { includeLikes: false, includeRecurrence: false, includeSoftDeletion: true },
    { includeLikes: false, includeRecurrence: false, includeSoftDeletion: false },
  ];

  let events = null;
  for (const [index, profile] of profiles.entries()) {
    try {
      events = await findEvents(profile);
      break;
    } catch (error) {
      const missingOptionalLikes =
        profile.includeLikes && isUnavailablePrismaRelationError(error, "likes");
      const staleEventSchema =
        isMissingPrismaTableError(error) ||
        ["recurrence", "recurrenceUntil", "deletedAt", "category", "categoryId"].some((field) =>
          isUnavailablePrismaRelationError(error, field)
        );

      if ((!missingOptionalLikes && !staleEventSchema) || index === profiles.length - 1) {
        throw error;
      }
    }
  }

  const savedEventIds = new Set();
  if (userId && prisma.eventFavorite) {
    try {
      const favorites = await prisma.eventFavorite.findMany({
        where: { userId },
        select: { eventId: true },
      });
      favorites.forEach(({ eventId }) => savedEventIds.add(eventId));
    } catch (error) {
      if (!isUnavailablePrismaRelationError(error, "eventFavorite")) {
        throw error;
      }
    }
  }

  return events
    .map((event) => {
      const normalized = normalizeEvent(event);
      return normalized
        ? { ...normalized, isSaved: savedEventIds.has(normalized.id) }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate) || a.id.localeCompare(b.id));
}

export async function getPublishedEventCityNames() {
  const findCities = ({ includeRecurrence, includeSoftDeletion }) => prisma.event.findMany({
    where: getPublicEventWhere(new Date(), { includeRecurrence, includeSoftDeletion }),
    distinct: ["city"],
    select: { city: true },
  });

  const profiles = [
    { includeRecurrence: true, includeSoftDeletion: true },
    { includeRecurrence: false, includeSoftDeletion: true },
    { includeRecurrence: false, includeSoftDeletion: false },
  ];

  for (const [index, profile] of profiles.entries()) {
    try {
      const events = await findCities(profile);
      return unique(events.map((event) => event.city)).sort((a, b) => a.localeCompare(b));
    } catch (error) {
      const staleEventSchema =
        isMissingPrismaTableError(error) ||
        ["recurrence", "recurrenceUntil", "deletedAt", "category", "categoryId"].some((field) =>
          isUnavailablePrismaRelationError(error, field)
        );

      if (!staleEventSchema || index === profiles.length - 1) {
        throw error;
      }
    }
  }

  return [];
}

export function getEventCities(events) {
  return unique(events.map((event) => event.cityLabel)).sort((a, b) => a.localeCompare(b));
}

export function getEventCategories(events) {
  return unique(
    events.flatMap((event) => {
      const names = (event.categoryTags || []).map((category) => category.name).filter(Boolean);
      return names.length ? names : [event.type];
    })
  ).sort((a, b) => a.localeCompare(b));
}

export function filterEvents(events, { query = "", location = "", category = "", date = "", business = "" } = {}) {
  const queryValue = String(query || "").trim().toLowerCase();
  const locationValue = String(location || "").trim().toLowerCase();
  const categoryValue = String(category || "").trim().toLowerCase();
  const dateKeys = getDateWindowKeys(date);

  return events.filter((event) => {
    if (business && event.businessId !== business) return false;
    if (queryValue) {
      const haystack = [
        event.title,
        event.description,
        event.venue,
        event.cityLabel,
        ...(event.tags || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!haystack.includes(queryValue)) {
        return false;
      }
    }

    if (locationValue) {
      const locationHaystack = [event.cityLabel, event.city, event.state]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!locationHaystack.includes(locationValue)) {
        return false;
      }
    }

    if (categoryValue) {
      const categoryHaystack = [event.type, ...(event.categoryTags || []).map((item) => item.name)]
        .filter(Boolean)
        .map((value) => value.toLowerCase());

      if (!categoryHaystack.includes(categoryValue)) {
        return false;
      }
    }

    if (
      dateKeys &&
      !(event.dateKeys || [event.dateKey]).some((dateKey) => dateKeys.has(dateKey))
    ) {
      return false;
    }

    return true;
  });
}

export function groupEventsByDate(events) {
  const groups = new Map();

  for (const event of events) {
    const key = event.dateKey || "undated";
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(event);
  }

  return Array.from(groups.entries()).map(([dateKey, items]) => ({
    dateKey,
    label: formatShortDateLabel(dateKey),
    items,
  }));
}

export async function getEventsPageData(filters = {}, { userId = null } = {}) {
  const [events, managedCities, managedCategories] = await Promise.all([
    getPublishedEvents(userId),
    prisma.city.findMany({ select: { name: true, state: true }, orderBy: { name: "asc" } }),
    getEventCategoryOptions().catch((error) => {
      if (isMissingPrismaTableError(error)) return [];
      throw error;
    }),
  ]);
  const filteredEvents = filterEvents(events, filters);

  return {
    allEvents: events,
    filteredEvents,
    groupedEvents: groupEventsByDate(filteredEvents),
    cities: mergeEventCityLabels(managedCities, events),
    categories: unique([...managedCategories.map((category) => category.name), ...getEventCategories(events)]).sort((a, b) => a.localeCompare(b)),
  };
}

export async function getEventById(id, occurrenceDate = null) {
  const findEvent = ({ includeRecurrence, includeSoftDeletion, includeCategory }) =>
    prisma.event.findFirst({
      where: {
        id,
        ...getPublicEventAccessWhere({ includeRecurrence, includeSoftDeletion }),
      },
      select: {
        id: true,
        creatorId: true,
        title: true,
        createdAt: true,
        description: true,
        imageUrl: true,
        eventUrl: true,
        addressName: true,
        address: true,
        city: true,
        state: true,
        startDate: true,
        endDate: true,
        timezone: true,
        ...(includeRecurrence
          ? { recurrence: true, recurrenceUntil: true }
          : {}),
        tags: { select: { name: true, slug: true } },
        ...(includeCategory ? { category: { select: { id: true, name: true, slug: true } } } : {}),
        business: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    });

  const profiles = [
    { includeRecurrence: true, includeSoftDeletion: true, includeCategory: true },
    { includeRecurrence: true, includeSoftDeletion: true },
    { includeRecurrence: false, includeSoftDeletion: true },
    { includeRecurrence: false, includeSoftDeletion: false },
  ];
  let event = null;

  for (const [index, profile] of profiles.entries()) {
    try {
      event = await findEvent(profile);
      break;
    } catch (error) {
      const staleEventSchema =
        isMissingPrismaTableError(error) ||
        ["recurrence", "recurrenceUntil", "deletedAt", "category", "categoryId"].some((field) =>
          isUnavailablePrismaRelationError(error, field)
        );

      if (!staleEventSchema || index === profiles.length - 1) {
        throw error;
      }
    }
  }

  if (!event) return null;
  if (occurrenceDate && isRecurringEvent(event)) {
    if (typeof occurrenceDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate)) return null;
    const day = fromZonedTime(`${occurrenceDate}T00:00:00`, event.timezone);
    if (!Number.isFinite(+day) || formatEventDateKey(day, event.timezone) !== occurrenceDate) return null;
    const result = normalizeEvent(event, day);
    const first = result?.occurrences[0];
    return first?.dateKeys.includes(occurrenceDate) ? result : null;
  }
  return normalizeEvent(event);
}
