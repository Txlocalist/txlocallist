import { listProspectContacts } from "@/lib/prospect-contacts";
import { requireImportAdmin, importJson, importErrorResponse } from "./_shared";
export const runtime = "nodejs";
export async function GET(request) {
  try { await requireImportAdmin(request); return importJson(await listProspectContacts(Object.fromEntries(new URL(request.url).searchParams))); }
  catch (error) { return importErrorResponse(error); }
}
