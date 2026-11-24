-- CreateEnum
CREATE TYPE "Engine" AS ENUM ('CHATGPT', 'PERPLEXITY', 'GEMINI', 'CLAUDE');

-- CreateEnum
CREATE TYPE "AnswerOrigin" AS ENUM ('SCHEDULED', 'WIDGET_FRESH', 'VISITOR_CHAT');

-- AlterTable
ALTER TABLE "llm_prompts" ADD COLUMN     "companyId" TEXT,
ADD COLUMN     "currentVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "footerOrder" INTEGER,
ADD COLUMN     "isFooter" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "promptSetId" TEXT,
ADD COLUMN     "source" VARCHAR(24) NOT NULL DEFAULT 'AUTO';

-- AlterTable
ALTER TABLE "llm_prompt_executions" ADD COLUMN     "brandMentioned" BOOLEAN,
ADD COLUMN     "companyId" TEXT,
ADD COLUMN     "costUsd" DOUBLE PRECISION,
ADD COLUMN     "engine" "Engine",
ADD COLUMN     "error" TEXT,
ADD COLUMN     "idempotencyKey" VARCHAR(200),
ADD COLUMN     "latencyMs" INTEGER,
ADD COLUMN     "origin" "AnswerOrigin" NOT NULL DEFAULT 'SCHEDULED',
ADD COLUMN     "ownCited" BOOLEAN,
ADD COLUMN     "promptVersionId" TEXT,
ADD COLUMN     "rawResponseKey" VARCHAR(500),
ADD COLUMN     "runBatchId" TEXT,
ADD COLUMN     "sampleIndex" INTEGER,
ADD COLUMN     "settings" JSONB,
ADD COLUMN     "status" VARCHAR(16),
ADD COLUMN     "webSearch" BOOLEAN;

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "askAiSessionId" TEXT,
ADD COLUMN     "scoreReasons" JSONB,
ALTER COLUMN "phone" DROP NOT NULL;

-- CreateTable
CREATE TABLE "prompt_sets" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "kind" VARCHAR(24) NOT NULL DEFAULT 'CUSTOM',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompt_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_versions" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "locale" VARCHAR(10) NOT NULL DEFAULT 'en-IN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompt_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "run_batches" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "trigger" VARCHAR(16) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'RUNNING',
    "plannedCalls" INTEGER NOT NULL,
    "completedCalls" INTEGER NOT NULL DEFAULT 0,
    "failedCalls" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "samplesPerPrompt" INTEGER NOT NULL,
    "engines" "Engine"[],
    "formulaVersion" INTEGER NOT NULL,
    "engineConfig" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "run_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_sources" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "companyId" TEXT,
    "url" VARCHAR(2000) NOT NULL,
    "normalizedUrl" VARCHAR(2000) NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "title" VARCHAR(500),
    "position" INTEGER,
    "isOwn" BOOLEAN NOT NULL DEFAULT false,
    "competitorName" VARCHAR(255),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answer_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visibility_metrics" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "runBatchId" TEXT,
    "subjectName" VARCHAR(255) NOT NULL,
    "isSelf" BOOLEAN NOT NULL,
    "engine" "Engine",
    "promptSetId" TEXT,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "windowEnd" TIMESTAMPTZ(3) NOT NULL,
    "n" INTEGER NOT NULL,
    "mentions" INTEGER NOT NULL,
    "mentionRate" DOUBLE PRECISION,
    "rangeLow" DOUBLE PRECISION,
    "rangeHigh" DOUBLE PRECISION,
    "sov" DOUBLE PRECISION,
    "ownCitations" INTEGER NOT NULL DEFAULT 0,
    "ownCitationRate" DOUBLE PRECISION,
    "ownCitationLow" DOUBLE PRECISION,
    "ownCitationHigh" DOUBLE PRECISION,
    "avgPosition" DOUBLE PRECISION,
    "rankedMentions" INTEGER NOT NULL DEFAULT 0,
    "consistency" DOUBLE PRECISION,
    "consistencyLow" DOUBLE PRECISION,
    "consistencyHigh" DOUBLE PRECISION,
    "formulaVersion" INTEGER NOT NULL,
    "computedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visibility_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "method_changes" (
    "id" TEXT NOT NULL,
    "formulaVersion" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "method_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crawler_audits" (
    "id" TEXT NOT NULL,
    "companyId" TEXT,
    "domain" VARCHAR(255) NOT NULL,
    "kind" VARCHAR(8) NOT NULL DEFAULT 'FULL',
    "email" VARCHAR(255),
    "ipHash" VARCHAR(64),
    "status" VARCHAR(16) NOT NULL DEFAULT 'QUEUED',
    "maxPages" INTEGER NOT NULL DEFAULT 25,
    "summary" JSONB,
    "siteIssues" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "crawler_audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crawler_page_results" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "url" VARCHAR(2000) NOT NULL,
    "bot" VARCHAR(40) NOT NULL,
    "robotsAllowed" BOOLEAN NOT NULL,
    "robotsRule" VARCHAR(500),
    "robotsLine" INTEGER,
    "httpStatus" INTEGER,
    "blockedBy" VARCHAR(100),
    "rawChars" INTEGER NOT NULL,
    "renderedChars" INTEGER NOT NULL,
    "readableRatio" DOUBLE PRECISION NOT NULL,
    "missingFacts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "factsPresent" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "jsonLdTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metaRobots" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "latencyMs" INTEGER,
    "verdict" VARCHAR(8) NOT NULL,
    "issues" JSONB NOT NULL,
    "rawExcerpt" TEXT,
    "renderedExcerpt" TEXT,
    "missingSections" JSONB,

    CONSTRAINT "crawler_page_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_sites" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "domains" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "siteKey" VARCHAR(64) NOT NULL,
    "setupToken" VARCHAR(64),
    "status" VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    "placement" JSONB NOT NULL DEFAULT '{}',
    "themeVersions" JSONB NOT NULL DEFAULT '[]',
    "currentTheme" INTEGER NOT NULL DEFAULT 0,
    "engines" "Engine"[],
    "followUpEngines" "Engine"[],
    "maxEnginesPerMsg" INTEGER NOT NULL DEFAULT 2,
    "maxMsgsPerChat" INTEGER NOT NULL DEFAULT 8,
    "maxChatsPerDay" INTEGER NOT NULL DEFAULT 3,
    "cacheHours" INTEGER NOT NULL DEFAULT 24,
    "dailyCallBudget" INTEGER NOT NULL DEFAULT 300,
    "topicGuard" VARCHAR(16) NOT NULL DEFAULT 'standard',
    "consentMode" VARCHAR(24) NOT NULL DEFAULT 'DEFAULT_ON',
    "strictRegions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "noticeVersion" INTEGER NOT NULL DEFAULT 1,
    "noticeText" TEXT,
    "forms" JSONB NOT NULL DEFAULT '[]',
    "ctas" JSONB NOT NULL DEFAULT '[]',
    "icpDescription" TEXT,
    "tone" TEXT,
    "qualification" JSONB NOT NULL DEFAULT '[]',
    "alertRecipients" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSeenAt" TIMESTAMPTZ(3),
    "lastSeenUrl" VARCHAR(1000),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ask_ai_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_sessions" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "visitorId" VARCHAR(64) NOT NULL,
    "pageUrl" VARCHAR(1000) NOT NULL,
    "referrer" VARCHAR(1000),
    "locale" VARCHAR(16),
    "country" VARCHAR(8),
    "questionPromptId" TEXT,
    "optedOut" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),
    "leadId" TEXT,
    "score" INTEGER,
    "scoreReasons" JSONB,
    "stage" VARCHAR(16),
    "fit" DOUBLE PRECISION,
    "intentFlags" JSONB,
    "signals" JSONB,
    "summary" TEXT,
    "summaryJson" JSONB,
    "summarizedAt" TIMESTAMPTZ(3),
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "objections" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "competitorsMentioned" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sentiment" VARCHAR(16),
    "unanswered" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "nextStep" TEXT,
    "offersShown" INTEGER NOT NULL DEFAULT 0,
    "lastSkipAtTurn" INTEGER,
    "visitorTurns" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "ask_ai_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_messages" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" VARCHAR(16) NOT NULL,
    "brandKind" VARCHAR(24),
    "text" TEXT NOT NULL,
    "engine" "Engine",
    "executionId" TEXT,
    "redacted" BOOLEAN NOT NULL DEFAULT false,
    "meta" JSONB,
    "costUsd" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ask_ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_form_submissions" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "formId" VARCHAR(64) NOT NULL,
    "trigger" VARCHAR(32) NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "valuesEnc" TEXT,
    "qualValues" JSONB,
    "shownAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedAt" TIMESTAMPTZ(3),
    "submittedAt" TIMESTAMPTZ(3),
    "skippedAt" TIMESTAMPTZ(3),
    "durationMs" INTEGER,

    CONSTRAINT "ask_ai_form_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_visitor_events" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "sessionId" TEXT,
    "visitorId" VARCHAR(64),
    "type" VARCHAR(32) NOT NULL,
    "data" JSONB,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ask_ai_visitor_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_consent_choices" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "choice" VARCHAR(16) NOT NULL,
    "noticeVersion" INTEGER NOT NULL,
    "pageUrl" VARCHAR(1000) NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ask_ai_consent_choices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ask_ai_chat_digests" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "periodEnd" TIMESTAMPTZ(3) NOT NULL,
    "chats" INTEGER NOT NULL,
    "hotLeads" INTEGER NOT NULL,
    "clusters" JSONB NOT NULL,
    "objections" JSONB NOT NULL,
    "competitors" JSONB NOT NULL,
    "unanswered" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ask_ai_chat_digests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_counters" (
    "key" VARCHAR(200) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "brand_facts" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "label" VARCHAR(255) NOT NULL,
    "value" TEXT NOT NULL,
    "unit" VARCHAR(32),
    "validFrom" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validTo" TIMESTAMPTZ(3),
    "origin" VARCHAR(16) NOT NULL DEFAULT 'USER',
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "severity" VARCHAR(8) NOT NULL DEFAULT 'NORMAL',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_facts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_claims" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "factKey" VARCHAR(64),
    "statedValue" TEXT NOT NULL,
    "quote" TEXT NOT NULL,
    "verdict" VARCHAR(16) NOT NULL,
    "likelySourceUrl" VARCHAR(2000),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answer_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_domains" (
    "domain" VARCHAR(255) NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "classifiedBy" VARCHAR(16) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "source_domains_pkey" PRIMARY KEY ("domain")
);

-- CreateTable
CREATE TABLE "company_sources" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "normalizedUrl" VARCHAR(2000) NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "title" VARCHAR(500),
    "brandPresent" BOOLEAN,
    "competitorsPresent" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastCheckedAt" TIMESTAMPTZ(3),
    "snapshotHash" VARCHAR(64),
    "pitchStatus" VARCHAR(24) NOT NULL DEFAULT 'not_started',
    "contactNote" TEXT,
    "wrongFactKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "company_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixes" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    "priority" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "impact" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "effort" VARCHAR(2) NOT NULL DEFAULT 'M',
    "why" TEXT,
    "expectedEffect" TEXT,
    "targetUrl" VARCHAR(2000),
    "payload" JSONB NOT NULL DEFAULT '{}',
    "publishTarget" VARCHAR(16) NOT NULL DEFAULT 'MANUAL',
    "publishedRef" VARCHAR(500),
    "previousRevisionRef" VARCHAR(500),
    "dedupeKey" VARCHAR(300) NOT NULL,
    "createdBy" VARCHAR(16) NOT NULL DEFAULT 'SYSTEM',
    "approvedBy" VARCHAR(255),
    "approvedAt" TIMESTAMPTZ(3),
    "publishedAt" TIMESTAMPTZ(3),
    "verification" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fix_evidence" (
    "id" TEXT NOT NULL,
    "fixId" TEXT NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "refId" VARCHAR(200) NOT NULL,
    "label" VARCHAR(500),
    "quote" TEXT,

    CONSTRAINT "fix_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fix_events" (
    "id" TEXT NOT NULL,
    "fixId" TEXT NOT NULL,
    "actor" VARCHAR(255),
    "fromStatus" VARCHAR(16),
    "toStatus" VARCHAR(16) NOT NULL,
    "note" TEXT,
    "diff" JSONB,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fix_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "annotations" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "label" VARCHAR(500) NOT NULL,
    "fixId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "annotations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "prompt_sets_companyId_name_key" ON "prompt_sets"("companyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_versions_promptId_version_key" ON "prompt_versions"("promptId", "version");

-- CreateIndex
CREATE INDEX "run_batches_companyId_createdAt_idx" ON "run_batches"("companyId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "answer_sources_executionId_idx" ON "answer_sources"("executionId");

-- CreateIndex
CREATE INDEX "answer_sources_companyId_normalizedUrl_idx" ON "answer_sources"("companyId", "normalizedUrl");

-- CreateIndex
CREATE INDEX "answer_sources_companyId_domain_idx" ON "answer_sources"("companyId", "domain");

-- CreateIndex
CREATE INDEX "visibility_metrics_companyId_computedAt_idx" ON "visibility_metrics"("companyId", "computedAt" DESC);

-- CreateIndex
CREATE INDEX "visibility_metrics_companyId_engine_subjectName_idx" ON "visibility_metrics"("companyId", "engine", "subjectName");

-- CreateIndex
CREATE UNIQUE INDEX "method_changes_formulaVersion_key" ON "method_changes"("formulaVersion");

-- CreateIndex
CREATE INDEX "crawler_audits_companyId_createdAt_idx" ON "crawler_audits"("companyId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "crawler_audits_domain_createdAt_idx" ON "crawler_audits"("domain", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "crawler_page_results_auditId_idx" ON "crawler_page_results"("auditId");

-- CreateIndex
CREATE UNIQUE INDEX "ask_ai_sites_siteKey_key" ON "ask_ai_sites"("siteKey");

-- CreateIndex
CREATE UNIQUE INDEX "ask_ai_sites_setupToken_key" ON "ask_ai_sites"("setupToken");

-- CreateIndex
CREATE INDEX "ask_ai_sites_companyId_idx" ON "ask_ai_sites"("companyId");

-- CreateIndex
CREATE INDEX "ask_ai_sessions_siteId_startedAt_idx" ON "ask_ai_sessions"("siteId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "ask_ai_sessions_companyId_startedAt_idx" ON "ask_ai_sessions"("companyId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "ask_ai_sessions_visitorId_idx" ON "ask_ai_sessions"("visitorId");

-- CreateIndex
CREATE INDEX "ask_ai_messages_sessionId_createdAt_idx" ON "ask_ai_messages"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "ask_ai_form_submissions_sessionId_idx" ON "ask_ai_form_submissions"("sessionId");

-- CreateIndex
CREATE INDEX "ask_ai_visitor_events_siteId_type_at_idx" ON "ask_ai_visitor_events"("siteId", "type", "at");

-- CreateIndex
CREATE INDEX "ask_ai_visitor_events_sessionId_idx" ON "ask_ai_visitor_events"("sessionId");

-- CreateIndex
CREATE INDEX "ask_ai_consent_choices_sessionId_idx" ON "ask_ai_consent_choices"("sessionId");

-- CreateIndex
CREATE INDEX "ask_ai_chat_digests_siteId_periodEnd_idx" ON "ask_ai_chat_digests"("siteId", "periodEnd" DESC);

-- CreateIndex
CREATE INDEX "usage_counters_expiresAt_idx" ON "usage_counters"("expiresAt");

-- CreateIndex
CREATE INDEX "brand_facts_companyId_key_idx" ON "brand_facts"("companyId", "key");

-- CreateIndex
CREATE INDEX "answer_claims_companyId_verdict_idx" ON "answer_claims"("companyId", "verdict");

-- CreateIndex
CREATE INDEX "answer_claims_executionId_idx" ON "answer_claims"("executionId");

-- CreateIndex
CREATE INDEX "company_sources_companyId_domain_idx" ON "company_sources"("companyId", "domain");

-- CreateIndex
CREATE UNIQUE INDEX "company_sources_companyId_normalizedUrl_key" ON "company_sources"("companyId", "normalizedUrl");

-- CreateIndex
CREATE INDEX "fixes_companyId_status_priority_idx" ON "fixes"("companyId", "status", "priority" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "fixes_companyId_dedupeKey_key" ON "fixes"("companyId", "dedupeKey");

-- CreateIndex
CREATE INDEX "fix_evidence_fixId_idx" ON "fix_evidence"("fixId");

-- CreateIndex
CREATE INDEX "fix_events_fixId_at_idx" ON "fix_events"("fixId", "at");

-- CreateIndex
CREATE INDEX "annotations_companyId_at_idx" ON "annotations"("companyId", "at");

-- CreateIndex
CREATE INDEX "llm_prompts_companyId_isActive_idx" ON "llm_prompts"("companyId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "llm_prompt_executions_idempotencyKey_key" ON "llm_prompt_executions"("idempotencyKey");

-- CreateIndex
CREATE INDEX "llm_prompt_executions_companyId_origin_executedAt_idx" ON "llm_prompt_executions"("companyId", "origin", "executedAt");

-- CreateIndex
CREATE INDEX "llm_prompt_executions_promptId_engine_executedAt_idx" ON "llm_prompt_executions"("promptId", "engine", "executedAt");

-- CreateIndex
CREATE INDEX "llm_prompt_executions_runBatchId_idx" ON "llm_prompt_executions"("runBatchId");

-- AddForeignKey
ALTER TABLE "llm_prompts" ADD CONSTRAINT "llm_prompts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "llm_prompts" ADD CONSTRAINT "llm_prompts_promptSetId_fkey" FOREIGN KEY ("promptSetId") REFERENCES "prompt_sets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "llm_prompt_executions" ADD CONSTRAINT "llm_prompt_executions_runBatchId_fkey" FOREIGN KEY ("runBatchId") REFERENCES "run_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "llm_prompt_executions" ADD CONSTRAINT "llm_prompt_executions_promptVersionId_fkey" FOREIGN KEY ("promptVersionId") REFERENCES "prompt_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_sets" ADD CONSTRAINT "prompt_sets_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_versions" ADD CONSTRAINT "prompt_versions_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "llm_prompts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_batches" ADD CONSTRAINT "run_batches_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_sources" ADD CONSTRAINT "answer_sources_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "llm_prompt_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visibility_metrics" ADD CONSTRAINT "visibility_metrics_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawler_audits" ADD CONSTRAINT "crawler_audits_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawler_page_results" ADD CONSTRAINT "crawler_page_results_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "crawler_audits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_sites" ADD CONSTRAINT "ask_ai_sites_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_sessions" ADD CONSTRAINT "ask_ai_sessions_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "ask_ai_sites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_messages" ADD CONSTRAINT "ask_ai_messages_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ask_ai_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_form_submissions" ADD CONSTRAINT "ask_ai_form_submissions_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ask_ai_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_visitor_events" ADD CONSTRAINT "ask_ai_visitor_events_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "ask_ai_sites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_consent_choices" ADD CONSTRAINT "ask_ai_consent_choices_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ask_ai_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ask_ai_chat_digests" ADD CONSTRAINT "ask_ai_chat_digests_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "ask_ai_sites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_facts" ADD CONSTRAINT "brand_facts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_claims" ADD CONSTRAINT "answer_claims_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "llm_prompt_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_sources" ADD CONSTRAINT "company_sources_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixes" ADD CONSTRAINT "fixes_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_evidence" ADD CONSTRAINT "fix_evidence_fixId_fkey" FOREIGN KEY ("fixId") REFERENCES "fixes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_events" ADD CONSTRAINT "fix_events_fixId_fkey" FOREIGN KEY ("fixId") REFERENCES "fixes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "annotations" ADD CONSTRAINT "annotations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ── Backfills (idempotent) ─────────────────────────────────────────────────
-- Owning company for existing prompts, via their topic.
UPDATE "llm_prompts" p SET "companyId" = t."companyId"
FROM "llm_topics" t WHERE p."topicId" = t."id" AND p."companyId" IS NULL;

-- Version 1 for every existing prompt, so history stays comparable when prompts are edited.
INSERT INTO "prompt_versions" ("id", "promptId", "version", "text", "locale", "createdAt")
SELECT 'pv1_' || p."id", p."id", 1, p."query", 'en-IN', p."createdAt" FROM "llm_prompts" p
ON CONFLICT DO NOTHING;

-- Method v1 of the honest tracker.
INSERT INTO "method_changes" ("id", "formulaVersion", "note", "at") VALUES
('method_v1', 1, 'AI Visibility v1: real engine answers via official APIs with web search, k samples per prompt × engine, 28-day rolling window, 90% Wilson intervals, rates shown from n ≥ 30 (thin data 10–29).', now())
ON CONFLICT DO NOTHING;
