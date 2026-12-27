import type { NextConfig } from "next";
import path from "node:path";

/** The site is plain files in out/. There is no server: photos and fonts stay in the visitor's browser. */
const config: NextConfig = {
  output: "export",
  // Every page is a folder with an index.html, so its address ends with a slash, as in the links, the sitemap and the canonical tags.
  trailingSlash: true,
  // Several lockfiles live in this repo; pin the root to this app.
  turbopack: { root: path.join(__dirname) },
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
};

export default config;
