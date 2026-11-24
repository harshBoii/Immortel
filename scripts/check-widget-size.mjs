// Fails when the Ask AI widget exceeds its gzip budgets (loader ≤ 15 KB, panel ≤ 60 KB).
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const budgets = { "public/widget/ask-ai.js": 15 * 1024, "public/widget/ask-ai-panel.js": 60 * 1024 };
let failed = false;
for (const [file, max] of Object.entries(budgets)) {
  const gz = gzipSync(readFileSync(file)).length;
  const ok = gz <= max;
  failed ||= !ok;
  console.log(`${ok ? "✓" : "✗"} ${file}: ${(gz / 1024).toFixed(1)} KB gzipped (budget ${max / 1024} KB)`);
}
process.exit(failed ? 1 : 0);
