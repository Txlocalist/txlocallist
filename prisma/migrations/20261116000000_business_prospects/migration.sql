-- CreateTable
CREATE TABLE "BusinessProspectState" (
    "id" TEXT NOT NULL DEFAULT 'directory',
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BusinessProspectState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProspect" (
    "id" TEXT NOT NULL,
    "identityKey" TEXT NOT NULL,
    "sourceKey" TEXT,
    "name" TEXT NOT NULL,
    "cityName" TEXT NOT NULL,
    "cityId" TEXT,
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "categoryId" TEXT,
    "claimedById" TEXT,
    "claimedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "businessId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessProspect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProspectContact" (
    "id" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "emailKey" TEXT NOT NULL DEFAULT '',
    "token" TEXT NOT NULL,
    "firstOpenedAt" TIMESTAMP(3),
    "lastOpenedAt" TIMESTAMP(3),
    "visitCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessProspectContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProspectImportBatch" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "importedBy" TEXT NOT NULL,
    "headers" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessProspectImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProspectImportRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessProspectImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProspectVisit" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessProspectVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspect_identityKey_key" ON "BusinessProspect"("identityKey");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspect_sourceKey_key" ON "BusinessProspect"("sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspect_businessId_key" ON "BusinessProspect"("businessId");

-- CreateIndex
CREATE INDEX "BusinessProspect_cityId_idx" ON "BusinessProspect"("cityId");

-- CreateIndex
CREATE INDEX "BusinessProspect_categoryId_idx" ON "BusinessProspect"("categoryId");

-- CreateIndex
CREATE INDEX "BusinessProspect_claimedById_activatedAt_idx" ON "BusinessProspect"("claimedById", "activatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspectContact_token_key" ON "BusinessProspectContact"("token");

-- CreateIndex
CREATE INDEX "BusinessProspectContact_lastOpenedAt_id_idx" ON "BusinessProspectContact"("lastOpenedAt", "id");

-- CreateIndex
CREATE INDEX "BusinessProspectContact_createdAt_id_idx" ON "BusinessProspectContact"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspectContact_prospectId_emailKey_key" ON "BusinessProspectContact"("prospectId", "emailKey");

-- CreateIndex
CREATE INDEX "BusinessProspectImportBatch_createdAt_idx" ON "BusinessProspectImportBatch"("createdAt");

-- CreateIndex
CREATE INDEX "BusinessProspectImportRow_contactId_createdAt_idx" ON "BusinessProspectImportRow"("contactId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspectImportRow_batchId_rowNumber_key" ON "BusinessProspectImportRow"("batchId", "rowNumber");

-- CreateIndex
CREATE INDEX "BusinessProspectVisit_contactId_openedAt_idx" ON "BusinessProspectVisit"("contactId", "openedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProspectVisit_contactId_eventId_key" ON "BusinessProspectVisit"("contactId", "eventId");

-- AddForeignKey
ALTER TABLE "BusinessProspect" ADD CONSTRAINT "BusinessProspect_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspect" ADD CONSTRAINT "BusinessProspect_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspect" ADD CONSTRAINT "BusinessProspect_claimedById_fkey" FOREIGN KEY ("claimedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspect" ADD CONSTRAINT "BusinessProspect_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspectContact" ADD CONSTRAINT "BusinessProspectContact_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "BusinessProspect"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspectImportRow" ADD CONSTRAINT "BusinessProspectImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "BusinessProspectImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspectImportRow" ADD CONSTRAINT "BusinessProspectImportRow_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "BusinessProspectContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProspectVisit" ADD CONSTRAINT "BusinessProspectVisit_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "BusinessProspectContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "BusinessProspectState" ("id", "revision") VALUES ('directory', 0);
