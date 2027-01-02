import { TextPage, Written } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { Picture } from "@/components/site/Table";
import { TryIt } from "@/components/site/TryIt";
import { TYPED } from "@/lib/results";
import { NAME, pageMeta, PERSON, SITE } from "@/lib/site";

const TITLE = "Text to handwriting, in your own hand", SAYS = "Type or paste a text and get it in your own handwriting, made from one photo of your writing. Save it as a picture or print it. Free, and there’s no account.";
export const metadata = pageMeta("/text-to-handwriting/", TITLE, SAYS);
const DATA = { "@context": "https://schema.org", "@type": "Article", headline: TITLE, description: SAYS, url: `${SITE}/text-to-handwriting/`, dateModified: TYPED, author: PERSON, publisher: { "@type": "Organization", name: NAME, url: SITE }, image: `${SITE}/typed/card.webp` };

export default function Page() {
  return (
    <TextPage title={TITLE} lead="Make a font from one photo of your writing. Then type or paste a text, and save it as a picture or print it. It’s free, there’s no account, and the photo stays on your device.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA).replace(/</g, "\\u003c") }} />
      <Picture soon src="/typed/card.webp" size={[1800, 1200]} alt="Violet handwriting on ruled paper: Happy birthday, Anna! We hope the sun comes out, and that somebody else does the washing-up. Love, Kim and Tom">Typed in the app and saved with Save as picture. The handwriting belongs to somebody who gave it to a research collection.</Picture>
      <p className="mt-8!"><Link href="/make/" className="button">Make a font</Link></p>

      <h2>How to do it</h2>
      <ol>
        <li><strong>Copy six short lines</strong> onto any paper with a dark pen. You find them under <Link href="/make/">Make a font</Link>.</li>
        <li><strong>Take a photo of them.</strong> The app makes your font and asks about letters it isn’t sure of.</li>
        <li><strong>Type on the ruled paper</strong> that opens, or paste your text there.</li>
        <li><strong>Choose how it looks.</strong> A slider sets the size. The ink can be violet, blue, black or red. The paper can be lined or plain. With <strong>No paper</strong> you save only the words, for a photo or a story, and there’s white ink for dark pictures.</li>
        <li><strong>Press Save as picture.</strong> You get a PNG file. On a phone that can share files, <strong>Share as picture</strong> hands it to another app. For a PDF, press <strong>Print</strong> and save as PDF from there.</li>
      </ol>
      <p>You take the photo only once. The font is kept in this browser, so next time you open it and type. Save a backup too, in case the browser clears it.</p>

      <h2>Try it with somebody else’s hand</h2>
      <p>Type anything here. These six people’s fonts were made with this tool. They wrote on a tablet, so no photo was involved. To save or print, you need a font of your own, or the example photo under <Link href="/make/">Make a font</Link>.</p>
      <div className="mt-6 max-w-none!"><TryIt /></div>

      <h2>A few words or a whole page</h2>
      <p>For a few words, the picture is a small card. A longer text gets a wider sheet, so that it looks like a page.</p>
      <Picture src="/typed/page.webp" size={[1800, 1860]} alt="A full page of blue handwriting on ruled paper, a letter that begins: Dear Anna, we are back home, and the house is far too quiet.">321 words in one picture. <a href="/typed/page.webp">See it in full size</a></Picture>
      <p>Don’t put much more than that into one picture. It’s never wider than 1,800 pixels, so the more you type, the smaller the writing gets.</p>
      <p>Print a longer text instead. It runs on over as many pages as it needs. At the usual size, the letter above takes two pages of A4 or US Letter.</p>

      <h2>What makes a text look typed</h2>
      <Written hand={8} says="Letters take turns.">all the best</Written>
      <Written hand={8} says="The same font without turns: both e’s are the same, and so are both t’s." style={{ fontFeatureSettings: '"calt" 0' }}>all the best</Written>
      <p>Nobody writes a letter the same way twice. The six lines have every small letter in them at least two times. When a letter soon comes back in your text, the app uses your other writing of it, if it could read both. It also measures the gaps in your lines, so that every pair of letters has its own distance.</p>
      <p>If the result is too tidy for you, open <strong>Adjust</strong> and move <strong>Neatness</strong> towards As written. There’s more in the guide on <Link href="/guides/letters-that-look-written/">why a handwriting font looks fake</Link>.</p>

      <h2>What it can’t do</h2>
      <ul>
        <li><strong>It doesn’t join letters.</strong> If your writing is joined up, it comes out with separate letters.</li>
        <li><strong>The rows are straight.</strong> They start at the same margin, and they don’t climb or sink as they may when you write by hand.</li>
        <li><strong>Words repeat.</strong> With two writings of each letter, you’ll often see a “the” in a long text that looks like an earlier one.</li>
      </ul>

      <h2>What it’s good for</h2>
      <p>Use it for a card or a note, and for a label on a jar. It also suits a recipe that somebody asked you for, or a page in your planner.</p>
      <div className="max-w-[26rem]!"><Picture src="/typed/recipe.webp" size={[1800, 2040]} alt="A recipe for plum cake in black handwriting on plain white paper, with a list of ingredients and three short steps.">Black ink, without lines, in a third person’s hand.</Picture></div>
      <p>For a text with a layout, install the font and write in <Link href="/guides/word-and-google-docs/">Word</Link> or <Link href="/guides/canva/">Canva</Link>. Google Docs takes no fonts of your own, but it does take the picture.</p>
      <p>Use your own handwriting, or one you have permission to use. If the writing is on an old letter or a recipe card, here is <Link href="/font-from-old-letters/">how to make a font from that</Link>.</p>
      <p className="text-soft">The handwriting on this page is from <a href="https://doi.org/10.24432/C5FG8S">UJI Pen Characters (Version 2)</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. We made fonts from it and typed these texts with them. <Link href="/about/#credits">All credits</Link></p>
    </TextPage>
  );
}
