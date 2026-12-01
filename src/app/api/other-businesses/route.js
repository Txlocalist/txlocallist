// The public imported directory was retired. Private prospects must never be
// exposed through this old, unauthenticated endpoint.
export async function GET() {
  return Response.json({ success: false, error: "This directory is no longer available." }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
