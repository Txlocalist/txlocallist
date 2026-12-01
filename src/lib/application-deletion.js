import { del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";

export function isManagedResumeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && /^[a-z0-9-]+\.(?:private|public)\.blob\.vercel-storage\.com$/i.test(url.hostname)
      && /^\/applications\/resumes\/[a-z0-9._-]+$/i.test(url.pathname)
      && !url.search && !url.hash;
  } catch { return false; }
}

export async function deleteBusinessApplication({ id, confirmed, user }, db = prisma, removeBlob = del) {
  if (!confirmed) return { success: false, error: "Confirm deletion of the application and its resume." };
  const application = await db.businessApplication.findUnique({
    where: { id }, include: { business: { select: { ownerId: true } } },
  });
  if (!application) return { success: true };
  if (!user || (user.role !== "ADMIN" && application.business.ownerId !== user.id)) {
    return { success: false, error: "You cannot delete this application." };
  }
  const url = application.resumeUrl?.trim();
  if (url) {
    if (!isManagedResumeUrl(url)) return { success: false, error: "The stored resume could not be verified. Contact support before deleting it." };
    const shared = await db.businessApplication.count({ where: { resumeUrl: application.resumeUrl, id: { not: id } } });
    if (!shared) {
      // Delete storage first so a network failure leaves the URL available to retry.
      // Blob deletion is idempotent, including if the database write below fails.
      try { await removeBlob(url); }
      catch (error) {
        if (error?.name !== "BlobNotFoundError" && error?.status !== 404 && error?.statusCode !== 404) {
          return { success: false, error: "The resume could not be deleted. Please try again; your application is still available." };
        }
      }
    }
  }
  await db.businessApplication.deleteMany({ where: { id, ...(user.role === "ADMIN" ? {} : { business: { ownerId: user.id } }) } });
  return { success: true };
}
