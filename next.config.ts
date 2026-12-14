import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The WordPress plugin zip is built on download from these sources.
  outputFileTracingIncludes: { "/api/public/wordpress-plugin": ["./integrations/wordpress/floatic-ask-ai/**"] },
  images: {
    remotePatterns: [
      // HeyGen previews (avatars, talking photos, etc.)
      { protocol: "https", hostname: "files2.heygen.ai" },
      { protocol: "https", hostname: "files.heygen.ai" },
      { protocol: "https", hostname: "resource2.heygen.ai" },
      { protocol: "https", hostname: "static.heygen.ai" },
    ],
  },
  // Ask AI widget bundles are loaded cross-origin from customer sites (the panel is an ES module,
  // which browsers only load cross-origin with CORS). Short cache so new versions roll out quickly.
  async headers() {
    return [
      {
        source: "/widget/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
          { key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/robust/:path*',
        destination: `https://robust-neon.vercel.app/:path*`,
      },
      // The marketing page is a self-contained static file in public/. Serving it as a
      // real file (rather than injecting its markup into a React page) keeps its inline
      // <script> executing — scripts added via innerHTML never run — and keeps ~900KB of
      // embedded imagery out of the client JS bundle.
      // Old download link (the static zip is gone; the plugin is now built with this app's URL).
      { source: '/integrations/floatic-ask-ai.zip', destination: '/api/public/wordpress-plugin' },
      { source: '/integrations/immortel-ask-ai.zip', destination: '/api/public/wordpress-plugin' }, // pre-rename link
      {
        source: '/landing',
        destination: '/landing.html',
      },
    ]
  }
};

export default nextConfig;
