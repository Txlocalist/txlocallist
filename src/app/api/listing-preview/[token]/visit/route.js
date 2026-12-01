import { getCurrentUser } from "@/lib/auth/session";
import { recordProspectVisit } from "@/lib/prospect-contacts";
import { importJson, importErrorResponse, readContactJson } from "@/app/api/admin/contacts/_shared";
export const runtime = "nodejs";
export async function POST(request, { params }) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 });
    const body = await readContactJson(request);
    const user = await getCurrentUser().catch(() => null);
    return importJson(await recordProspectVisit((await params).token, body.eventId, { role: user?.role, userAgent: request.headers.get("user-agent") || "", purpose: [request.headers.get("purpose"), request.headers.get("sec-purpose"), request.headers.get("x-purpose")].filter(Boolean).join(" ") }));
  } catch (error) { return importErrorResponse(error); }
}
