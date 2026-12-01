import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function createNextConfig(phase: string): NextConfig {
  const defaultDistDir =
    phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next";

  return {
    distDir: process.env.NEXT_DIST_DIR || defaultDistDir,
    poweredByHeader: false,
    images: {
      unoptimized: true,
    },
    experimental: {
      optimizePackageImports: ["lucide-react", "motion"],
      staleTimes: {
        dynamic: 30,
        static: 180,
      },
    },
    async headers() {
      return [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "X-Frame-Options", value: "SAMEORIGIN" },
            { key: "X-DNS-Prefetch-Control", value: "off" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            {
              key: "Permissions-Policy",
              value: "camera=(self), microphone=(self), geolocation=()",
            },
          ],
        },
      ];
    },
  };
}
