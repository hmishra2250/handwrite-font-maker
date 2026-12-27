import type { MetadataRoute } from "next";
import { CHECKED, GUIDES } from "@/lib/guides";
import { TESTED, TYPED } from "@/lib/results";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";
/** Pages without a date have none we could vouch for. */
export default function sitemap(): MetadataRoute.Sitemap {
  const dated = ["/guides/", ...GUIDES.map((g) => `/guides/${g.slug}/`), "/calligraphr-alternative/", "/privacy/"];
  return [...["/", "/make/", "/sheet/", "/about/"].map((path) => ({ url: SITE + path })), ...dated.map((path) => ({ url: SITE + path, lastModified: CHECKED })), ...["/accuracy/", "/font-from-old-letters/", "/how-it-works/"].map((path) => ({ url: SITE + path, lastModified: TESTED })), { url: `${SITE}/text-to-handwriting/`, lastModified: TYPED }];
}
