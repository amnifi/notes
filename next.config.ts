import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function config(phase: string): NextConfig {
  return {
    // Bottom-left would cover the sidebar's user menu.
    devIndicators: { position: "bottom-right" },
    cacheComponents: true,
    partialPrefetching: true,
    reactCompiler: true,
    // Loaded from node_modules at runtime: BullMQ ships Lua scripts it reads
    // from disk, and Bull Board finds its UI files with a hidden require.
    serverExternalPackages: [
      "bullmq",
      "ioredis",
      "@bull-board/api",
      "@bull-board/hono",
      "@bull-board/ui",
    ],
    env: {
      // Names the service worker's caches. A new value per build makes the
      // browser install the worker again, which drops the previous build's
      // files. "dev" turns caching off, since dev chunks change in place.
      NEXT_PUBLIC_SW_VERSION:
        phase === PHASE_DEVELOPMENT_SERVER ? "dev" : crypto.randomUUID(),
    },
    experimental: {
      agentUpgrade: "security",
      // Not `useOffline`: it replays a Server Action whose fetch rejected,
      // but the action may already have run (the response is what got lost),
      // so creates would duplicate and toggles flip back.
      // The repo lives on a FUSE (NTFS) mount where file-change events don't
      // arrive: skip the persistent dev cache, which would otherwise restore
      // stale output on restart.
      ...(process.env.NEXT_POLL && { turbopackFileSystemCacheForDev: false }),
    },
    // Poll instead of waiting for file-change events (see above).
    ...(process.env.NEXT_POLL && {
      watchOptions: { pollIntervalMs: 1000 },
    }),
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
    async redirects() {
      // Reminders used to be "Today"; keep old bookmarks and installed
      // app shortcuts working.
      return [
        // The app moved under /app/v1; keep old bookmarks, sent links and
        // installed app shortcuts working. Temporary, since /app/* is where
        // the new interface will live.
        {
          source:
            "/app/:first((?!(?:v1|reminders|notes|docs)(?:/|$))[^/]+)/:rest*",
          destination: "/app/v1/:first/:rest*",
          permanent: false,
        },
        {
          source: "/app/v1/today",
          destination: "/app/reminders",
          permanent: true,
        },
        // Home, Reminders, Notes and Docs moved out of v1; query strings carry
        // over, so older notification links still open their snooze sheet.
        { source: "/app/v1", destination: "/app", permanent: false },
        {
          source: "/app/v1/reminders",
          destination: "/app/reminders",
          permanent: false,
        },
        {
          source: "/app/v1/:section(notes|docs)/:path*",
          destination: "/app/:section/:path*",
          permanent: false,
        },
        // Profile, AI and team pages moved into one Settings area.
        ...[
          ["/app/v1/profile", "/app/v1/settings/account"],
          ["/app/v1/ai", "/app/v1/settings/ai"],
          ["/app/v1/organization", "/app/v1/settings/team"],
        ].map(([source, destination]) => ({
          source,
          destination,
          permanent: true,
        })),
      ];
    },
    async rewrites() {
      // Admin moved back out of Settings to /app/v1/admin. Browsers may still
      // hold the old permanent /app/admin -> /app/settings/admin redirect,
      // so the old URLs show the admin pages instead of redirecting back,
      // which would loop.
      return [
        {
          source: "/app/v1/settings/admin/ai",
          destination: "/app/v1/admin/ai",
        },
        { source: "/app/v1/settings/admin", destination: "/app/v1/admin" },
      ];
    },
    async headers() {
      return [
        {
          // Attachments (PDFs) may be framed by the app's own pages.
          source: "/((?!api/files/).*)",
          headers: [{ key: "X-Frame-Options", value: "DENY" }],
        },
        {
          source: "/api/files/:path*",
          headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
        },
        {
          source: "/(.*)",
          headers: [
            {
              key: "Content-Security-Policy",
              value: "base-uri 'self'; object-src 'none'",
            },
            { key: "X-Content-Type-Options", value: "nosniff" },
            {
              // Nothing here uses these, embedded pages included.
              key: "Permissions-Policy",
              value: "camera=(), microphone=(), geolocation=()",
            },
            {
              key: "Referrer-Policy",
              value: "strict-origin-when-cross-origin",
            },
          ],
        },
        {
          // Always fetch the worker fresh so a deploy reaches open tabs.
          source: "/sw.js",
          headers: [
            {
              key: "Content-Type",
              value: "application/javascript; charset=utf-8",
            },
            {
              key: "Cache-Control",
              value: "no-cache, no-store, must-revalidate",
            },
            {
              key: "Content-Security-Policy",
              value: "default-src 'self'; script-src 'self'",
            },
          ],
        },
      ];
    },
  };
}
