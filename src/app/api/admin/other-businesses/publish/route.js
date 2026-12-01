import { revalidatePath } from "next/cache";
import { commitProspectImport } from "@/lib/business-prospects";
import { importErrorResponse, importJson, readImportUpload, readImportProof, requireImportAdmin } from "../_shared";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request) {
  try {
    const admin = await requireImportAdmin(request, true);
    const { file, form } = await readImportUpload(request);
    const result = await commitProspectImport(file, readImportProof(form), admin);
    revalidatePath("/admin/contacts"); revalidatePath("/admin/other-businesses");
    return importJson(result);
  } catch (error) { return importErrorResponse(error); }
}
