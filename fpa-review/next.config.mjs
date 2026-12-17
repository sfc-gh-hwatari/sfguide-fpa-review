// `output: "standalone"` is required for the App Runtime deployment.
// `images.unoptimized` avoids needing the sharp package.
//
// `turbopack.root` and `outputFileTracingRoot` are pinned to this app's own directory because
// Next.js 16 + Turbopack walks upward looking for a lockfile and silently re-roots the project if
// it finds one in a parent directory (`/` returns 404, chunk URLs get the wrong prefix).

import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// `npm run build:try` / `npm run dev:sample` set NEXT_PUBLIC_SAMPLE_MODE=1: a static export for
// GitHub Pages under /sfguide-fpa-review/try whose pages are app/**/*.sample.tsx, so the API
// routes (route.ts) are left out; lib/sample answers /api/* in the browser from recorded Live
// responses. Built with webpack (`next build --webpack`).
const sample = process.env.NEXT_PUBLIC_SAMPLE_MODE === "1";

/** @type {import('next').NextConfig} */
const nextConfig = sample
  ? {
      output: "export",
      basePath: "/sfguide-fpa-review/try",
      trailingSlash: true,
      // Two entries: with a single one, the webpack app loader receives a string (Next.js 16.4).
      pageExtensions: ["sample.tsx", "sample.ts"],
      turbopack: { root: __dirname },
      images: { unoptimized: true },
      devIndicators: false,
    }
  : {
      output: "standalone",
      outputFileTracingRoot: __dirname,
      turbopack: { root: __dirname },
      images: { unoptimized: true },
      // snowflake-sdk uses dynamic requires and optional native addons. Keep it and the
      // SAR SDK external so the standalone server loads them from node_modules.
      serverExternalPackages: ["@snowflake/sar-sdk", "snowflake-sdk"],
    };

export default nextConfig;
