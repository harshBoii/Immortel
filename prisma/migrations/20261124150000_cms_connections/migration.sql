-- CreateTable
CREATE TABLE "cms_connections" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "provider" VARCHAR(16) NOT NULL,
    "siteRef" VARCHAR(255),
    "tokenEnc" TEXT,
    "collectionId" VARCHAR(255),
    "bodyField" VARCHAR(64) NOT NULL DEFAULT 'post-body',
    "status" VARCHAR(16) NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cms_connections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cms_connections_companyId_provider_key" ON "cms_connections"("companyId", "provider");

-- AddForeignKey
ALTER TABLE "cms_connections" ADD CONSTRAINT "cms_connections_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

