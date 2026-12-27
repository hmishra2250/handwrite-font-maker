import type { Metadata } from "next";

/** Where the app lives. Set NEXT_PUBLIC_SITE when building for another address. */
export const SITE = (process.env.NEXT_PUBLIC_SITE ?? "https://handwrite-font-maker.vercel.app").replace(/\/+$/, "");
export const NAME = "Handwrite Font Maker";
export const CODE = "https://github.com/hmishra2250/handwrite-font-maker";
export const MAKER = { name: "Himadri Mishra", url: "https://www.himadri.dev/", github: "https://github.com/hmishra2250" };
/** The maker as search engines read it. */
export const PERSON = { "@type": "Person", "@id": `${MAKER.url}#person`, name: MAKER.name, url: MAKER.url, sameAs: [MAKER.github] };

/** Made by tools/share.mjs. */
const SHARE = { url: "/share.png", width: 1200, height: 630, alt: "“Turn your handwriting into a font”, written in one of the example hands on lined school paper" };
/** Search engines cut longer titles off. */
const LONGEST_TITLE = 61;
/** What search engines, browser tabs and shared links say about a page. `path` starts and ends with a slash. The name goes behind the title where it fits, and always on the start page. */
export const pageMeta = (path: string, title: string, description: string): Metadata => ({
  title: { absolute: path === "/" || `${title} | ${NAME}`.length <= LONGEST_TITLE ? `${title} | ${NAME}` : title }, description, alternates: { canonical: path },
  openGraph: { type: "website", siteName: NAME, locale: "en_GB", url: path, title, description, images: [SHARE] },
  twitter: { card: "summary_large_image", title, description, images: [SHARE] },
});
