"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Card, btn, btnPrimary, input } from "./ui";
import { Skeleton } from "@/app/components/common/Skeleton";

const Checking = () => <div className="flex items-center gap-2" role="status"><Skeleton className="h-5 w-20 rounded-full" /><Skeleton className="h-3.5 w-28" /><span className="sr-only">Checking connection…</span></div>;

type Data = { wordpress: { siteUrl: string; status: string; siteTitle: string | null } | null; connections: Array<{ provider: string; siteRef: string | null; collectionId: string | null; bodyField: string; status: string }> };

export function ConnectionsClient() {
  const [d, setD] = useState<Data | null>(null);
  const [token, setToken] = useState("");
  const [bodyField, setBodyField] = useState("post-body");
  const [msg, setMsg] = useState<string | null>(null);
  const [collections, setCollections] = useState<Array<{ id: string; displayName: string }>>([]);
  const load = useCallback(async () => setD(await fetch("/api/visibility/connections").then((r) => r.json())), []);
  useEffect(() => { let live = true; fetch("/api/visibility/connections").then((r) => r.json()).then((j) => { if (live) setD(j); }); return () => { live = false; }; }, []);
  const wf = d?.connections.find((c) => c.provider === "WEBFLOW");
  async function connect(collectionId?: string) {
    const res = await fetch("/api/visibility/connections", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: "WEBFLOW", token, bodyField, collectionId }) });
    const j = await res.json();
    if (!res.ok) return setMsg(j.error);
    setCollections(j.collections ?? []);
    setMsg(`Connected to ${j.site.displayName}`);
    load();
  }
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Card title="1 · WordPress">
        {!d ? <Checking /> : d.wordpress ? <p className="text-sm"><Badge tone={d.wordpress.status === "active" ? "good" : "warn"}>{d.wordpress.status}</Badge> {d.wordpress.siteTitle ?? d.wordpress.siteUrl}</p> : <p className="text-sm text-muted-foreground">Not connected.</p>}
        <p className="mt-2 text-xs text-muted-foreground">Posts and pages via the WordPress REST API; JSON-LD and llms.txt via the Immortel plugin.</p>
        <div className="mt-3 flex gap-2"><Link className={btn} href="/connection/wordpress">{!d ? "WordPress settings" : d.wordpress ? "Manage" : "Connect"}</Link><a className={btn} href="/api/public/wordpress-plugin">Plugin</a></div>
      </Card>
      <Card title="2 · Framer">
        <p className="text-sm">Add the Ask AI code component (or the script snippet) to your site. Fixes are given as copy-paste HTML + JSON-LD.</p>
        <p className="mt-2 text-xs text-muted-foreground">Native CMS publishing for Framer depends on Framer&apos;s server API access and is not enabled yet.</p>
      </Card>
      <Card title="3 · Webflow">
        {!d ? <Checking /> : wf ? <p className="text-sm"><Badge tone="good">connected</Badge> collection {wf.collectionId ?? "—"} · body field “{wf.bodyField}”</p> : <p className="text-sm text-muted-foreground">Not connected.</p>}
        <div className="mt-2 space-y-2">
          <input className={input} type="password" placeholder="Webflow site API token (cms:read, cms:write)" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Webflow token" />
          <input className={input} placeholder="Rich-text field slug (default post-body)" value={bodyField} onChange={(e) => setBodyField(e.target.value)} aria-label="Body field" />
          <button className={btnPrimary} onClick={() => connect()} disabled={!token}>Connect Webflow</button>
          {collections.length ? <select className={input} onChange={(e) => connect(e.target.value)} defaultValue="" aria-label="Collection"><option value="" disabled>Publish fixes into collection…</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.displayName}</option>)}</select> : null}
        </div>
      </Card>
      {msg ? <p className="text-xs text-muted-foreground md:col-span-3" role="status">{msg}</p> : null}
    </div>
  );
}
