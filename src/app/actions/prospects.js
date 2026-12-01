"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { claimBusinessProspect } from "@/lib/business-prospects";
import { validContactToken } from "@/lib/prospect-store";
export async function claimProspectAction(_previous, formData) {
  const token = formData.get("token")?.toString();
  if (!validContactToken(token)) return { error: "This preview is unavailable." };
  if (formData.get("confirmed") !== "yes") return { error: "Confirm that you represent this business." };
  const user = await getCurrentUser();
  if (!user) redirect(`/signup?intent=owner&next=${encodeURIComponent(`/listing-preview/${token}/claim`)}`);
  let result;
  try { result = await claimBusinessProspect(token, user); }
  catch (error) { if (error.status) return { error: error.message }; console.error("[prospect-claim] Claim failed"); return { error: "We couldn't complete this claim. Please try again." }; }
  revalidatePath("/", "layout");
  redirect(result.liveUrl || `/dashboard/get-started?listing=${encodeURIComponent(result.businessId)}`);
}
