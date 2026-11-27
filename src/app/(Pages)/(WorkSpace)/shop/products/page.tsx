'use client';

import { useEffect, useState } from 'react';
import { ShopProductsStats } from '@/app/components/shop/ShopProductsStats';
import { ShopProductsCharts } from '@/app/components/shop/ShopProductsCharts';
import { ShopProductsTable } from '@/app/components/shop/ShopProductsTable';
import { LoadingRegion, SkeletonRows } from '@/app/components/common/Skeleton';
import { useCurrentContext } from '@/app/components/common/useCurrentContext';

type ProductNode = {
  id: string;
  shopifyGid: string;
  title: string;
  status: string;
  handle: string;
  totalInventory: number;
  onlineStoreUrl: string | null;
  priceMinAmount: string | null;
  priceMaxAmount: string | null;
  currencyCode: string | null;
  shopifyCreatedAt: string;
  shopifyUpdatedAt: string;
};

type ApiResponse =
  | {
      success: true;
      data: ProductNode[];
    }
  | {
      success: false;
      error: string;
    };

export default function ShopProductsPage() {
  const [products, setProducts] = useState<ProductNode[]>([]);
  const { shopify, loading: contextLoading } = useCurrentContext();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/shop/products', { credentials: 'include' });
        const json: ApiResponse = await res.json();

        if (!res.ok || !json.success) {
          const message = (!res.ok && 'Failed to load products') || ('error' in json && json.error) || 'Failed to load products';
          if (!cancelled) setError(message);
          return;
        }

        if (!cancelled) {
          setProducts(json.data);
        }
      } catch (err) {
        console.error('Failed to fetch Shopify products', err);
        if (!cancelled) setError('Failed to fetch Shopify products');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      // Trigger a fresh sync from Shopify into our DB
      await fetch('/api/shopify/product', { credentials: 'include' });
      // Then reload from our products table
      const res = await fetch('/api/shop/products', { credentials: 'include' });
      const json: ApiResponse = await res.json();
      if (!res.ok || !json.success) {
        const message =
          (!res.ok && 'Failed to refresh products') ||
          ('error' in json && json.error) ||
          'Failed to refresh products';
        setError(message);
        return;
      }
      setProducts(json.data);
    } catch (err) {
      console.error('Failed to refresh Shopify products', err);
      setError('Failed to refresh Shopify products');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      // If query is cleared, reload base list from products table
      setSearching(true);
      setError(null);
      try {
        const res = await fetch('/api/shop/products', { credentials: 'include' });
        const json: ApiResponse = await res.json();
        if (!res.ok || !json.success) {
          const message =
            (!res.ok && 'Failed to load products') ||
            ('error' in json && json.error) ||
            'Failed to load products';
          setError(message);
          return;
        }
        setProducts(json.data);
      } catch (err) {
        console.error('Failed to fetch Shopify products', err);
        setError('Failed to fetch Shopify products');
      } finally {
        setSearching(false);
      }
      return;
    }

    setSearching(true);
    setError(null);
    try {
      const res = await fetch('/api/mcp/products/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          query,
          page: 1,
          pageSize: 50,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const message =
          (!res.ok && 'Failed to search products') ||
          (json && json.error) ||
          'Failed to search products';
        setError(message);
        return;
      }

      setProducts(json.data as ProductNode[]);
    } catch (err) {
      console.error('Failed to search products', err);
      setError('Failed to search products');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto min-h-[60vh] px-6 pb-6 pt-2">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-foreground font-heading tracking-tight">
            Shop Intel · Products
          </h1>
          <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
            Live snapshot of your connected Shopify catalog, with product status and inventory insights.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search products (e.g. "black shoes", "shoes under 5000")'
              className="px-3 py-2 rounded-lg text-xs bg-[var(--glass-hover)] border border-[var(--glass-border)] focus:outline-none focus:ring-1 focus:ring-[var(--sibling-primary)] min-w-[260px]"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-3 py-2 rounded-lg text-xs font-medium border border-[var(--glass-border)] bg-[var(--sibling-primary)]/90 hover:bg-[var(--sibling-primary)] text-white transition-colors disabled:opacity-50"
            >
              {searching ? 'Searching…' : 'Search'}
            </button>
          </form>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3 py-2 rounded-lg text-xs font-medium border border-[var(--glass-border)] bg-[var(--glass-hover)] hover:bg-[var(--glass-hover)]/80 text-foreground transition-colors disabled:opacity-50"
          >
            {refreshing ? 'Refreshing…' : 'Refresh feed'}
          </button>
        </div>
      </div>

      {loading && (
        <LoadingRegion label="Loading products from Shopify" className="mt-6">
          <SkeletonRows rows={6} cols={4} />
        </LoadingRegion>
      )}

      {error && !loading && (
        <div className="mt-4 px-4 py-3 rounded-xl border border-destructive/40 bg-destructive/10 text-sm text-destructive">
          {error}
        </div>
      )}

      {!loading && !error && products.length === 0 && !contextLoading && (
        <div className="mt-6 text-sm text-muted-foreground">
          {shopify ? 'No products found in your connected Shopify store yet.' : 'No Shopify store connected. Connect one under Connections → Shopify.'}
        </div>
      )}

      {!loading && !error && products.length > 0 && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-6 items-start">
          <div>
            <ShopProductsTable products={products} />
          </div>
          <div className="space-y-3">
            <ShopProductsCharts products={products} />
            <ShopProductsStats products={products} />
          </div>
        </div>
      )}
    </div>
  );
}

