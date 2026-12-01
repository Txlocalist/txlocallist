import { revalidatePath } from "next/cache";
import { deleteProspectContacts } from "@/lib/prospect-contacts";
import { requireImportAdmin, importJson, importErrorResponse, readContactJson } from "../_shared";
export const maxDuration = 60;
export async function POST(request) {
  try {
    const admin = await requireImportAdmin(request, true);
    const result = await deleteProspectContacts(await readContactJson(request), admin);
    revalidatePath("/", "layout");
    return importJson(result);
  } catch (error) { return importErrorResponse(error); }
}
