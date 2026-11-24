/** Pure helpers for the source map / pitch list (no database access). */

/** Pitch ranking: citations × engines × prompt value. */
export function pitchScore(cited: number, engines: number, promptValue: number): number {
  return Math.round(cited * Math.max(1, engines) * Math.max(1, promptValue) * 10) / 10;
}

export function registrable(host: string): string {
  const parts = host.replace(/^www\./, "").split(".");
  if (parts.length <= 2) return parts.join(".");
  const twoPart = new Set(["co.in", "co.uk", "com.au", "org.in", "net.in", "gov.in", "ac.in", "co.jp", "com.br", "com.sg"]);
  const last2 = parts.slice(-2).join(".");
  return twoPart.has(last2) ? parts.slice(-3).join(".") : last2;
}
