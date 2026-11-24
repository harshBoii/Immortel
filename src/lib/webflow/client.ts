/**
 * Webflow Data API v2 client (site API token). Used to publish "missing content" fixes as CMS items
 * and to roll them back. Verify scopes/limits against Webflow's current docs before relying on it:
 * token needs cms:read + cms:write.
 */

const API = "https://api.webflow.com/v2";

export class WebflowClient {
  constructor(private token: string, private fetchImpl: typeof fetch = fetch) {}

  private async req<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetchImpl(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", accept: "application/json", ...(init.headers ?? {}) },
    });
    if (res.status === 401 || res.status === 403) throw new Error("WEBFLOW_UNAUTHORIZED");
    if (!res.ok) throw new Error(`WEBFLOW_ERROR:${res.status}:${(await res.text()).slice(0, 200)}`);
    return (res.status === 204 ? {} : await res.json()) as T;
  }

  listSites() {
    return this.req<{ sites: Array<{ id: string; displayName: string; shortName: string }> }>("/sites");
  }
  listCollections(siteId: string) {
    return this.req<{ collections: Array<{ id: string; displayName: string; slug: string }> }>(`/sites/${siteId}/collections`);
  }
  createItem(collectionId: string, fieldData: Record<string, unknown>) {
    return this.req<{ id: string }>(`/collections/${collectionId}/items`, { method: "POST", body: JSON.stringify({ isArchived: false, isDraft: false, fieldData }) });
  }
  publishItems(collectionId: string, itemIds: string[]) {
    return this.req<{ publishedItemIds?: string[] }>(`/collections/${collectionId}/items/publish`, { method: "POST", body: JSON.stringify({ itemIds }) });
  }
  /** Unpublish a live item (rollback). */
  unpublishItem(collectionId: string, itemId: string) {
    return this.req<unknown>(`/collections/${collectionId}/items/${itemId}/live`, { method: "DELETE" });
  }
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").slice(0, 80) || "page";
}

