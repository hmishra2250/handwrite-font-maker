import type { MetadataRoute } from "next";
import { CHECKED, checkedDay, GUIDES, PRIVACY } from "@/lib/guides";
import { TESTED, TYPED } from "@/lib/results";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";
/** Pages without a date have none we could vouch for. */
export default function sitemap(): MetadataRoute.Sitemap {
  const dated = [["/guides/", CHECKED], ...GUIDES.map((g) => [`/guides/${g.slug}/`, checkedDay(g)]), ["/calligraphr-alternative/", CHECKED], ["/privacy/", PRIVACY]];
  return [...["/", "/make/", "/sheet/", "/about/"].map((path) => ({ url: SITE + path })), ...dated.map(([path, lastModified]) => ({ url: SITE + path, lastModified })), ...["/accuracy/", "/font-from-old-letters/", "/how-it-works/"].map((path) => ({ url: SITE + path, lastModified: TESTED })), { url: `${SITE}/text-to-handwriting/`, lastModified: TYPED }];
}
