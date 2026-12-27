import { CHECKED, GUIDES, type Slug } from "@/lib/guides";
import { NAME, pageMeta, PERSON, SITE } from "@/lib/site";
import { SiteFooter, SiteHeader } from "./Chrome";
import Link from "./Link";

/** How plain headings, paragraphs and lists look in a text. As in an exercise book, the numbers of steps stand in the margin. */
const TEXT = [
  "min-w-0 *:max-w-[32rem]",
  "[&_h2]:mt-12 [&_h2]:scroll-mt-8 [&_h2]:text-title [&_h3]:mt-9 [&_p]:mt-4",
  "[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-soft",
  "[&_ol]:mt-5 [&_ol]:list-decimal [&_ol]:pl-9 [&_ol]:marker:text-[1.625rem] [&_ol]:marker:text-ink [&_ol]:marker:[font-family:'Hand_2']",
  "[&_ol>li]:border-l [&_ol>li]:border-margin [&_ol>li]:py-2 [&_ol>li]:pl-4",
  "[&_dl]:mt-5 [&_dl]:border-b [&_dl]:border-rule [&_dt]:border-t [&_dt]:border-rule [&_dt]:pt-3 [&_dt]:font-bold [&_dd]:pb-3",
].join(" ");

/** A page of text under one heading. */
export function TextPage({ title, lead, above, beside, children }: { title: string; lead: React.ReactNode; above?: React.ReactNode; beside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <div className={`mx-auto w-full max-w-6xl grow px-4 py-8 sm:px-8 md:py-12 ${beside ? "gap-x-24 lg:grid lg:grid-cols-[minmax(0,1fr)_auto]" : ""}`}>
        <main className={TEXT}>
          {above}
          <h1 className="text-large">{title}</h1>
          <p className="text-lead">{lead}</p>
          {children}
        </main>
        {beside}
      </div>
      <SiteFooter />
    </div>
  );
}

const find = (slug: Slug) => GUIDES.find((g) => g.slug === slug)!, at = (slug: Slug) => `/guides/${slug}/`;
export const guideMeta = (slug: Slug) => pageMeta(at(slug), find(slug).title, find(slug).says);
export const checkedOn = new Date(CHECKED).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** One guide, with the official pages it rests on below and all other guides beside it. */
export function Guide({ slug, lead, sources = [], children }: { slug: Slug; lead: React.ReactNode; sources?: [name: string, url: string][]; children: React.ReactNode }) {
  const { name, title, says } = find(slug), maker = { "@type": "Organization", name: NAME, url: SITE };
  const data = [
    { "@type": "BreadcrumbList", itemListElement: [["Guides", "/guides/"], [name, at(slug)]].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })) },
    { "@type": "Article", headline: title, description: says, url: SITE + at(slug), dateModified: CHECKED, author: PERSON, publisher: maker },
  ];
  const beside = (
    <nav aria-label="All guides" className="mt-16 lg:mt-14 lg:w-64">
      <h2 className="font-bold"><Link href="/guides/">All guides</Link></h2>
      <ul className="mt-2">
        {GUIDES.map((g) => <li key={g.slug} className="border-t border-rule py-1">{g.slug === slug ? <span aria-current="page" className="font-bold">{g.name}</span> : <Link href={at(g.slug)}>{g.name}</Link>}</li>)}
      </ul>
    </nav>
  );
  return (
    <TextPage title={title} lead={lead} beside={beside} above={<nav aria-label="Breadcrumb" className="mb-2"><Link href="/guides/">Guides</Link></nav>}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": data }).replace(/</g, "\\u003c") }} />
      {children}
      {sources.length > 0 && (
        <>
          <h2>Official help</h2>
          <p>Menus change now and then. We last checked this guide on {checkedOn}. These pages have the latest:</p>
          <ul>{sources.map(([name, url]) => <li key={url}><a href={url}>{name}</a></li>)}</ul>
        </>
      )}
    </TextPage>
  );
}

/** Words in one of the example hands, to show what a setting does. */
export function Written({ hand, says, style, children }: { hand: number; says: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <figure className="mt-5">
      <div className="pb-2 text-[2.75rem] leading-[3.75rem] text-ink" style={{ fontFamily: `"Hand ${hand}"`, ...style }}>{children}</div>
      <figcaption className="text-small text-soft">{says}</figcaption>
    </figure>
  );
}
