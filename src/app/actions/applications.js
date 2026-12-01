"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { deleteBusinessApplication } from "@/lib/application-deletion";

export async function deleteBusinessApplicationAction({ id, confirmed }) {
  const user = await requireUser();
  if (typeof id !== "string" || !id.trim()) return { success: false, error: "Application not found." };
  try {
    const result = await deleteBusinessApplication({ id, confirmed: confirmed === true, user });
    if (result.success) revalidatePath("/dashboard/applications");
    return result;
  } catch {
    return { success: false, error: "The application could not be deleted. Please try again." };
  }
}
