-- Brand facts suggested from the company's own website keep their source page and exact quote.
ALTER TABLE "brand_facts" ADD COLUMN "sourceUrl" VARCHAR(2000);
ALTER TABLE "brand_facts" ADD COLUMN "sourceQuote" TEXT;
