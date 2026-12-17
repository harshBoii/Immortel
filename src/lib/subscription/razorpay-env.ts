/**
 * Read a Razorpay env var defensively. Values pasted into Vercel keep any quotes literally
 * (`"rzp_test_…"` arrives with the quote marks), which silently breaks the API key, the
 * webhook secret or a plan id. Trim whitespace and one pair of wrapping quotes.
 */
export function readRazorpayEnv(name: string): string {
  let v = (process.env[name] ?? "").trim();
  if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v[v.length - 1] === v[0]) {
    v = v.slice(1, -1).trim();
  }
  // A lone leading or trailing quote (half-pasted value) is never part of a real value.
  return v.replace(/^["']|["']$/g, "").trim();
}

