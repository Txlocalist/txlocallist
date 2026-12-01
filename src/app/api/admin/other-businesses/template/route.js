import { createProspectSpreadsheet } from "@/lib/prospect-import-file";
import { downloadFormat, importErrorResponse, requireImportAdmin, spreadsheetResponse } from "../_shared";
export const runtime = "nodejs";
export async function GET(request) {
  try { await requireImportAdmin(request); const format = downloadFormat(request); return spreadsheetResponse(await createProspectSpreadsheet({ format, template: true }), format, "template"); }
  catch (error) { return importErrorResponse(error); }
}
