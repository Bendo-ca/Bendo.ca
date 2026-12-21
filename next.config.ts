import type { NextConfig } from "next";

const r2PublicUrl =
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL || process.env.R2_PUBLIC_URL;
const r2Hostname = r2PublicUrl ? new URL(r2PublicUrl).hostname : null;
const rawBuildId =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  process.env.CF_PAGES_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_APP_BUILD_ID ||
  Date.now().toString();
const appBuildId = rawBuildId.replace(/[^a-zA-Z0-9-_]/g, "") || "dev";

const nextConfig: NextConfig = {
  reactCompiler: true,
  env: {
    NEXT_PUBLIC_APP_BUILD_ID: appBuildId,
  },

  images: {
    remotePatterns: [
      ...(r2Hostname
        ? [
            {
              protocol: "https" as const,
              hostname: r2Hostname,
              pathname: "/**",
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "*.r2.dev",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
        pathname: "/**",
      }
    ],
  },
  transpilePackages: ["@radix-ui/react-label", "@radix-ui/react-primitive"],

  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://us-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://us.i.posthog.com/:path*",
      },
    ];
  },

  // Un SVG téléversé peut contenir du script : on l'isole (vaut aussi pour les fichiers statiques).
  async headers() {
    return [
      {
        source: "/uploads/:path*",
        headers: [{ key: "X-Content-Type-Options", value: "nosniff" }],
      },
      {
        source: "/uploads/:path(.*\\.(?:svg|SVG))",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
          },
        ],
      },
    ];
  },

  // The public browse section moved from /listings to /properties so the URL
  // matches what the site now calls it everywhere else. Permanent so any
  // shared or indexed link lands in the right place.
  async redirects() {
    return [
      { source: "/listings", destination: "/properties", permanent: true },
      {
        source: "/listings/:path*",
        destination: "/properties/:path*",
        permanent: true,
      },
    ];
  },

  generateBuildId: async () => appBuildId,
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
