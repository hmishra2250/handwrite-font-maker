import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/Chrome";
import { HomeSteps } from "@/components/site/HomeSteps";
import { OtherApp } from "@/components/make/OtherApp";
import Link from "@/components/site/Link";
import { TryIt } from "@/components/site/TryIt";
import { CARDS, choices, designs, photoCount, type Design } from "@/lib/cards/options";
import { NEAT, ONE_LINE } from "@/lib/hands";
import { COPY_LINES } from "@/lib/lines";
import { share, SIX } from "@/lib/results";
import { CODE, NAME, pageMeta, PERSON, SITE } from "@/lib/site";

export const metadata = pageMeta(
  "/", "Handwriting to font from a photo, free",
  "Make your own font from a photo of six handwritten lines or an old letter. No template, no account, free. Then write cards, notes and labels with it.",
);

const hand = (name: number | string) => ({ fontFamily: `"Hand ${name}"` }), unwritten = new RegExp(`([^${COPY_LINES[0]}]+)`);
/** What the font does, each shown in the hand of somebody whose font was made with this tool. */
const PROOF: [shown: ReactNode, says: string][] = [
  [
    [["as written", "As written"], ["very neat", "Very neat"]].map(([name, says]) => <span key={name} className="block" style={hand(name)}><span className="block font-sans text-small text-soft">{says}</span>{NEAT.text}</span>),
    "One slider makes your writing neater. It puts the letters on the line and evens out their height and thickness, but they keep their shapes.",
  ],
  [<span key="" style={hand(2)}>Mississippi, coffee, book</span>, "Letters you wrote twice take turns, so a double letter never looks stamped."],
  [<span key="" style={hand(11)}>mañana, façade, Übung, Århus</span>, "Letters with accents are built from your own letters, for the European languages in Latin script, Turkish and Vietnamese. Quotes, dashes and currency signs are made to match, from your letters or with your pen."],
  [
    <span key="" style={hand("one line")}>{ONE_LINE.text.split(unwritten).map((part, i) => (i % 2 ? <span key={i} className="rounded-sheet bg-wash text-soft">{part}</span> : part))}</span>,
    "This font was made from the first line alone. The paler characters were not in it, so the app made them up in the same style. It marks them for you, and you can write them yourself at any time.",
  ],
  [<span key="" style={hand(43)}>AVATAR To. We’ll yes!</span>, "Every pair of letters gets its own distance. The app measures the gaps in your lines for that."],
];
const QUESTIONS: [q: string, a: string, more?: [says: string, href: string]][] = [
  ["Is it really free?", "Yes. There is no paid version, no account and no limit on fonts or letters. The source code is open too."],
  ["May I use the font commercially?", "Yes. It is your handwriting and your font. Use it for books, cards, shirts or anything else you sell. If it is somebody else’s handwriting, such as an old letter, ask them or their family first."],
  ["Where does my photo go?", "Nowhere. The photo is read by your own browser, on your phone or computer. Your fonts are kept in this browser too. Browsers sometimes clear such data, Safari after seven days of use without a visit, so save a backup. You can check this: open the page, switch off the internet, and make your font.", ["How to check it", "/privacy/#check"]],
  ["Does it work in Word?", "Word on Windows and on a Mac uses the fonts installed on the computer, so install yours first. Then turn on Use Contextual Alternates for your text, and your letters take turns. Google Docs and Word in the browser do not take fonts of your own.", ["Use the font in Word", "/guides/word-and-google-docs/"]],
  ["Where else can I use it?", "You get ordinary font files (TTF, OTF and WOFF2), the kind that Pages, Photoshop, Procreate, Goodnotes, Cricut Design Space, Canva with a paid, Education or Nonprofits plan and websites take. On an iPhone or iPad you install the font from this page. Android itself cannot install fonts: there you type on this page and save your words as a picture, and a few apps such as Phonto open the font file. We have not tried every device and program ourselves, so tell us if something does not work.", ["Report a problem", `${CODE}/issues`]],
  ["Can it turn typed text into my handwriting?", "Yes. Make your font once, then type or paste your text on this site and save it as a picture, or print it. You can also save only the words, without paper, and put them on a photo. A picture has room for about 300 words, and a printed text can have as many pages as it needs.", ["Text to handwriting", "/text-to-handwriting/"]],
  ["Does it work with joined-up writing?", "Partly. Letters that touch are cut apart, and the app asks you about those it is not sure of. The font keeps your letters separate and does not join them again. If you join most letters, write them one by one on the printed sheet.", ["More about joined-up writing", "/guides/letters-that-look-written/"]],
  ["What if my writing is hard to read?", "You can make the font neater with a slider, but the shapes of the letters stay yours. If one letter is hard to read, open it, write it again on the screen and leave out the old one."],
  ["Do I have to print a template?", "No. Copy the six lines onto any paper, lined or squared paper too. If you like boxes better, there is a sheet to print, and you can also write on screen."],
  ["Can I use an old letter or notes?", "Yes, if the letters are clear and mostly apart. Choose “Use a page you have already written” and type what the page says, line by line. The first three lines are enough. Characters that are not on the page are made up in the same style.", ["Fonts from old letters", "/font-from-old-letters/"]],
  ["Which languages does it cover?", "The European languages in Latin script, with letters such as ñ, é, ø and ł, and also Turkish and Vietnamese. For Greek or Russian, print a sheet with your own characters. It does not work for scripts such as Arabic or Hindi, whose letters change when they meet."],
  ["Does pencil work?", "Yes, if it is not too faint. A dark pen gives smoother letters."],
];

function CardExamples({ items }: { items: Design[] }) {
  return <div className={`my-7 grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-6 ${items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}>
    {items.map(d => <Link key={d} href={`/make/?card=1&design=${d}`} aria-label={`Make ${designs[d].title}`} className="group block no-underline">
      {/* eslint-disable-next-line @next/next/no-img-element -- static illustrations in a static export */}
      <img src={`/cards/${d}.webp`} alt={designs[d].example} width={432} height={540} loading="lazy"
        className="w-full rounded-sm shadow-md motion-safe:transition-transform motion-safe:group-hover:-translate-y-1" />
      <span className="mt-2 block font-bold group-hover:underline">{designs[d].title}</span>
      <span className="text-small text-soft">{photoCount(designs[d].photos)}</span>
    </Link>)}
  </div>;
}

export default function Home() {
  const data = [
    { "@type": "WebApplication", name: NAME, url: SITE, applicationCategory: "DesignApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, isAccessibleForFree: true, license: `${CODE}/blob/main/LICENSE`, author: PERSON, description: `Turns a photo of six handwritten lines into a font, in the browser${CARDS ? ", and makes cards, labels and pictures in that handwriting" : ""}.` },
    { "@type": "FAQPage", mainEntity: QUESTIONS.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) },
  ];
  return (
    <>
      <link rel="preload" href="/hands/2.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": data }).replace(/</g, "\\u003c") }} />
      <SiteHeader />
      <main>
        <section className="ruled relative border-b border-rule" style={{ "--drop": "30px" } as React.CSSProperties}>
          <div aria-hidden="true" className="absolute inset-y-0 left-5 w-px bg-margin sm:left-16 xl:left-32" />
          <div className="mx-auto max-w-6xl py-8 pr-4 pl-9 sm:px-8 sm:pl-24 xl:pl-20">
            <h1 className="written text-[3rem] leading-[4rem] font-normal text-ink sm:text-[5rem] sm:leading-[6rem]" style={hand(2)}><span>Turn your handwriting</span> <span>into a font</span></h1>
            <p className="mt-8 max-w-2xl bg-paper/80 text-lead">From handwriting to font with one photo: copy six short lines onto any paper, take the picture, and type in your own handwriting. Make your own font without a template or an account, for free. The photo never leaves your device.</p>
            <p className="mt-6"><Link href="/make/" className="button">Make my font</Link></p>
          </div>
        </section>
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <OtherApp className="mt-6" />
          <section aria-label="Make your font" className="pt-4 pb-10"><HomeSteps /></section>
          <div className="flex flex-wrap items-center gap-x-4 pb-10">
            <Link href="/make/" className="link font-bold">Open saved fonts</Link>
            <span className="text-small text-soft">Use your handwriting again or open a backup from another device.</span>
          </div>
          <section className="py-12">
            <h2 className="text-large">Try a finished one</h2>
            <p className="mt-2 mb-8 max-w-2xl">Six people’s handwriting, made into fonts with this tool from the characters of the six lines. They wrote on a tablet, so no photo was involved. Type anything.</p>
            <TryIt />
          </section>
          {CARDS && <section className="border-t border-rule py-12" aria-labelledby="card-examples">
            <h2 className="text-large" id="card-examples">What will you write first?</h2>
            <p className="mt-2 max-w-2xl">Pick a design. Write in your own hand, save a picture and come back for the next occasion with the same font.</p>
            <CardExamples items={choices.slice(0, 4)} />
            {choices.length > 4 && <details className="mb-6">
              <summary className="cursor-pointer font-bold text-ink">See {choices.length - 4} more designs</summary>
              <CardExamples items={choices.slice(4)} />
            </details>}
            <Link className="button" href="/make/?card=1">Make a card in my handwriting</Link>
            <p className="mt-2 text-small text-soft">Start a new message in the maker. The examples use a sample handwriting.</p>
          </section>}
          <section className="py-12">
            <h2 className="text-large">What the font does</h2>
            <dl className="mt-8">
              {PROOF.map(([shown, says]) => (
                <div key={says} className="grid items-baseline gap-x-10 border-t border-rule py-6 md:grid-cols-[1.3fr_1fr]">
                  <dt className="text-[2.1rem] leading-[3.5rem] text-ink sm:text-[2.75rem]">{shown}</dt>
                  <dd>{says}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="py-12">
            <h2 className="text-large">It works with a page you already have</h2>
            <p className="mt-2 max-w-2xl">This page was written for a research collection, not for a font. We typed what it says, and the app found the letters. Nothing was mended by hand.</p>
            <div className="mt-8 grid items-center gap-x-12 gap-y-8 md:grid-cols-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- plain files, no server that could resize */}
              <figure><img src="/tests/letter-w0080.webp" width={1100} height={447} loading="lazy" decoding="async" className="h-auto w-full rounded-sheet" alt="Lines of slanted, joined-up handwriting on white paper. They begin: Our London business is good, but Vienna and Berlin are quiet." /><figcaption className="mt-2 text-small text-soft">The page, from the <a href="https://doi.org/10.25380/iastate.10062203">CSAFE Handwriting Database</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)</figcaption></figure>
              {/* eslint-disable-next-line @next/next/no-img-element -- plain files, no server that could resize */}
              <figure><img src="/tests/words-w0080.webp" width={1100} height={412} loading="lazy" decoding="async" className="h-auto w-full rounded-sheet" alt="In the same handwriting: Dear Anna, the jam was lovely, thank you! We’ll visit on Sunday, July 14, and bring a box of quinces. Love, Kim" /><figcaption className="mt-2 text-small text-soft">New words in the font made from it</figcaption></figure>
            </div>
            <p className="mt-6 max-w-2xl"><Link href="/font-from-old-letters/">Make a font from old letters, cards or recipes</Link>, with the pages that went less well.</p>
          </section>
          <section className="py-12">
            <h2 className="text-large">How well it reads</h2>
            <p className="mt-2 max-w-2xl">We made {SIX.photos} test photos by computer, from the pen strokes of 20 people. The networks never learned from their writing, but we tuned the app on other photos of it. It got {share(SIX.right, SIX.characters)} of the characters right before anybody mended anything, and {SIX.perfect} of the {SIX.photos} fonts had no mistake. When it is unsure, it asks you. Light shadows, folds and coloured paper hardly matter. Small letters in thick marker still go wrong.</p>
            <p className="mt-4 max-w-2xl"><Link href="/accuracy/">All test results</Link>, with three other free tools on the same pictures.</p>
          </section>
          <section className="py-12">
            <h2 className="text-large">Questions</h2>
            <div className="mt-6 max-w-3xl">
              {QUESTIONS.map(([q, a, more]) => (
                <details key={q} className="border-t border-rule py-3">
                  <summary className="cursor-pointer text-lead font-bold">{q}</summary>
                  <p className="mt-2 pb-2">{a}{more && <> <Link href={more[1]}>{more[0]}</Link></>}</p>
                </details>
              ))}
            </div>
            <p className="mt-6">More in the <Link href="/guides/">guides</Link>: a good photo, installing the font, and using it in Word, Canva, Cricut and on an iPad.</p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
