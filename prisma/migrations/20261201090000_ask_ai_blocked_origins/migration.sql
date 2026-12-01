-- Domains the Ask AI widget ran on but that the site does not allow (shown in Widget setup).
ALTER TABLE "ask_ai_sites" ADD COLUMN "blockedOrigins" JSONB NOT NULL DEFAULT '[]';
