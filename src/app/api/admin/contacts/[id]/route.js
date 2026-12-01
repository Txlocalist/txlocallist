import { getContactHistory } from "@/lib/prospect-contacts";
import { requireImportAdmin, importJson, importErrorResponse } from "../_shared";
export async function GET(request, { params }) {
  try { await requireImportAdmin(request); return importJson(await getContactHistory((await params).id, new URL(request.url).searchParams.get("page"))); }
  catch (error) { return importErrorResponse(error); }
}
