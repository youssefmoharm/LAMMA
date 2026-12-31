import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never the address of a page, even between LAMMA's own: some hold a search, and some a key.
  { key: "Referrer-Policy", value: "strict-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ["@lamma/core", "@lamma/database"],
  turbopack: { root: path.join(import.meta.dirname, "../..") },
  // Titles and sharing tags always arrive in the head. Chat apps look nowhere
  // else, and Next.js's own list of them leaves some out, such as Telegram.
  htmlLimitedBots: /.*/,
  experimental: {
    // Avatars are capped at 2 MB; leave room for the multipart envelope.
    serverActions: { bodySizeLimit: "3mb" },
  },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default createNextIntlPlugin({
  requestConfig: "./src/i18n/request.ts",
  experimental: { createMessagesDeclaration: "./src/messages/en.json" },
})(nextConfig);
