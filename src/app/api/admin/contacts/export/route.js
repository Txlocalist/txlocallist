import { exportProspectContacts } from "@/lib/prospect-contacts";
import { requireImportAdmin, importErrorResponse, readContactJson, spreadsheetResponse, downloadFormat } from "../_shared";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request) {
  try {
    await requireImportAdmin(request, true);
    const body = await readContactJson(request);
    const format = body.format === "xlsx" ? "xlsx" : "csv";
    return spreadsheetResponse(await exportProspectContacts({ ...body, format }), format, "contacts");
  } catch (error) { return importErrorResponse(error); }
}
export async function GET(request) {
  try {
    await requireImportAdmin(request);
    const params = Object.fromEntries(new URL(request.url).searchParams), format = downloadFormat(request);
    return spreadsheetResponse(await exportProspectContacts({ filters: params, format, campaignOnly: params.all !== "1" }), format, "contacts");
  } catch (error) { return importErrorResponse(error); }
}
