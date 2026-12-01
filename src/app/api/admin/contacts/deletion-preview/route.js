import { previewContactDeletion } from "@/lib/prospect-contacts";
import { requireImportAdmin, importJson, importErrorResponse, readContactJson } from "../_shared";
export async function POST(request) {
  try { await requireImportAdmin(request, true); const body = await readContactJson(request); return importJson(await previewContactDeletion(body.selection)); }
  catch (error) { return importErrorResponse(error); }
}
