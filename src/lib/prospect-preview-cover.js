import { prisma } from "@/lib/prisma";
import { matchPreviewCover } from "@/lib/preview-cover";

export async function getProspectPreviewCover(prospectId, categoryName, db = prisma) {
  const directoryCover = matchPreviewCover(categoryName);
  if (directoryCover) return directoryCover;

  // A location can have several contacts and imports. Read one category value
  // across all of them so every link shows the same artwork.
  const [source] = await db.$queryRaw`
    SELECT label.value AS labels
    FROM "BusinessProspectContact" c
    JOIN "BusinessProspectImportRow" r ON r."contactId" = c.id
    JOIN "BusinessProspectImportBatch" b ON b.id = r."batchId"
    CROSS JOIN LATERAL jsonb_each_text(r.data) AS label(key, value)
    WHERE c."prospectId" = ${prospectId}
      AND lower(regexp_replace(label.key, '[[:space:]_-]+', '', 'g')) = 'scrapedcategories'
      AND label.value ~ '[^[:space:]]'
    ORDER BY b."createdAt" DESC, b.id DESC, r."rowNumber", label.key
    LIMIT 1
  `;
  return matchPreviewCover(source?.labels);
}
