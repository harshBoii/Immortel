// A local "customer website" for E2E: embeds the Ask AI widget and has pages for the crawler check.
import http from "node:http";

const KEY = process.env.QA_SITE_KEY || "";
const APP = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const page = (title, body, extraHead = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>${extraHead}
<style>body{margin:0;font-family:Georgia,serif;color:#1f2937;background:#fbfaf7}header,main,footer{max-width:960px;margin:0 auto;padding:24px}footer{border-top:1px solid #e5e7eb;color:#6b7280;transform:translateZ(0);contain:layout;overflow:hidden}</style></head>
<body><header><b>Vyapar QA store</b> · <a href="/pricing">Pricing</a> · <a href="/about">About</a></header>${body}
<footer id="site-footer">© QA store · <a href="/about">About</a></footer>
<script src="${APP}/widget/ask-ai.js" data-site-key="${KEY}" async></script></body></html>`;

const routes = {
  "/": page("QA store", `<main><h1>GST billing for kirana stores</h1><p id="sentinel">Offline-first billing, inventory and GST reports for small retailers across India. Works on Android and Windows.</p><p>Thousands of shops use it every day for invoices, stock and payments.</p></main>`,
    `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"QA store"}</script>`),
  "/pricing": page("Pricing", `<main><div id="root"></div><script>document.getElementById('root').innerHTML='<h1>Pricing</h1><p>Silver costs ₹3,399 per year for one device and includes GST billing.</p><p>Gold plan adds three devices, inventory and e-invoicing for growing retailers.</p>';</script></main>`),
  "/about": page("About", `<main><h1>About</h1><p>Founded in 2016 in Bengaluru, the team builds simple billing tools for small retailers who need reliable offline invoicing.</p></main>`),
  "/robots.txt": "User-agent: PerplexityBot\nDisallow: /\n",
  "/health": "ok",
};

http.createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (/ClaudeBot/.test(req.headers["user-agent"] || "") && path !== "/robots.txt") {
    res.writeHead(403, { "Content-Type": "text/html" });
    return res.end("<html><body>Forbidden</body></html>");
  }
  const body = routes[path];
  if (body == null) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "Content-Type": path.endsWith(".txt") || path === "/health" ? "text/plain" : "text/html; charset=utf-8" });
  res.end(body);
}).listen(4100, "127.0.0.1", () => console.log("fixture site on :4100"));
