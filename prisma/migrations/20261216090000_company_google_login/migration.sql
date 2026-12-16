-- Sign in with Google: one connected Google account per workspace.
CREATE TABLE "company_google_logins" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "googleSub" VARCHAR(255) NOT NULL,
    "googleEmail" VARCHAR(255) NOT NULL,
    "connectedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMPTZ(3),

    CONSTRAINT "company_google_logins_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "company_google_logins_companyId_key" ON "company_google_logins"("companyId");
CREATE UNIQUE INDEX "company_google_logins_googleSub_key" ON "company_google_logins"("googleSub");

ALTER TABLE "company_google_logins" ADD CONSTRAINT "company_google_logins_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
