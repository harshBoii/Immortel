/**
 * Read a Dodo env var defensively. Values pasted into Vercel keep any quotes literally
 * (`"test_mode"` arrives with the quote marks), which silently breaks the API key, the
 * environment name or a product id. Trim whitespace and one pair of wrapping quotes.
 */
export function readDodoEnv(name: string): string {
  let v = (process.env[name] ?? "").trim();
  if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v[v.length - 1] === v[0]) {
    v = v.slice(1, -1).trim();
  }
  // A lone leading or trailing quote (half-pasted value) is never part of a real value.
  return v.replace(/^["']|["']$/g, "").trim();
}

export function getDodoEnvironment(): "test_mode" | "live_mode" {
  const raw = readDodoEnv("DODO_PAYMENTS_ENVIRONMENT") || "test_mode";
  if (raw !== "test_mode" && raw !== "live_mode") {
    throw new Error(
      `DODO_PAYMENTS_ENVIRONMENT must be "test_mode" or "live_mode" (got ${JSON.stringify(raw)})`
    );
  }
  return raw;
}
