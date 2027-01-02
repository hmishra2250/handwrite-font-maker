import type { NextConfig } from "next";
import path from "node:path";

if (process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_SITE) console.warn("NEXT_PUBLIC_SITE is not set: canonical links, the sitemap and share pictures will name https://handwrite-font-maker.vercel.app.");

/** The site is plain files in out/. There is no server: photos and fonts stay in the visitor's browser. */
const config: NextConfig = {
  output: "export",
  // Every page is a folder with an index.html, so its address ends with a slash, as in the links, the sitemap and the canonical tags.
  trailingSlash: true,
  // Several lockfiles live in this repo; pin the root to this app.
  turbopack: { root: path.join(__dirname) },
  poweredByHeader: false,
  agentRules: false,
  // What was fetched ahead of a page stays good: there is no server, and someone may copy six lines for a long time, or go offline.
  experimental: { agentUpgrade: false, staleTimes: { static: 31_536_000 } },
  images: { unoptimized: true },
};

export default config;
