import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    const previewHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    // These documents can contain private claim links. Only run first-party scripts.
    const privateScripts = { key: "Content-Security-Policy", value: "script-src-elem 'self' 'unsafe-inline'" };
    return [
      { source: "/listing-preview/:path*", headers: [...previewHeaders, privateScripts] },
      { source: "/api/listing-preview/:path*", headers: previewHeaders },
      { source: "/admin/:path*", headers: [privateScripts] },
      ...["/signup", "/login"].map((source) => ({
        source,
        has: [{ type: "query", key: "next" }],
        headers: [privateScripts],
      })),
    ];
  },
  turbopack: {
    root: __dirname,
  },
  images: {
    localPatterns: [
      {
        pathname: "/api/blob-image",
      },
      {
        pathname: "/addvertise-1.webp",
      },
      {
        pathname: "/welcome.webp",
      },
      {
        pathname: "/cowboy.webp",
      },
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
    ],
  },
};

export default nextConfig;
