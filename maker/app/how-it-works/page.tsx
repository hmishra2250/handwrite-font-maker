import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { Picture } from "@/components/site/Table";
import { KB, share, SIX, TESTED } from "@/lib/results";
import { CODE, MAKER, NAME, pageMeta, PERSON, SITE } from "@/lib/site";

const TITLE = "How small neural networks find letters in a photo", SAYS = `A font from one photo of handwriting, with three networks that fit in ${KB.all} KB and run in the browser. What works, what failed, and the numbers.`;
export const metadata = pageMeta("/how-it-works/", TITLE, SAYS);
const DATA = { "@context": "https://schema.org", "@type": "TechArticle", headline: TITLE, description: SAYS, url: `${SITE}/how-it-works/`, dateModified: TESTED, author: PERSON, publisher: { "@type": "Organization", name: NAME, url: SITE } };
const src = (file: string) => `${CODE}/blob/main/maker/lib/photo/${file}`;

export default function Page() {
  return (
    <TextPage title={TITLE} lead={`${NAME} turns one photo of six handwritten lines into a font. The photo never leaves the browser, so everything has to run on the visitor’s phone. Three small networks do the reading. Together they weigh ${KB.all} KB, less than the photo.`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA).replace(/</g, "\\u003c") }} />
      <h2>We already know the text</h2>
      <p>Reading unknown handwriting is hard and needs large models. But we don’t have to read. The visitor copies lines that we chose, or types what the page says. So the question is not “what does it say?” but “which ink is which letter?”. That is much easier, and a wrong answer shows, because the text does not fit.</p>

      <h2>From photo to letters</h2>
      <ol>
        <li><strong>Find the paper.</strong> Plain image processing finds the sheet, straightens it, evens out shadows and removes printed lines. What is left is ink. (<a href={src("paper.ts")}>paper.ts</a>, <a href={src("ink.ts")}>ink.ts</a>)</li>
        <li><strong>Read pieces of ink.</strong> The ink falls into connected pieces. An i is two pieces, and a joined word is one. Two networks with {KB.reader} KB and {KB.reader2} KB look at groups of neighbouring pieces and give every character a chance. We average their answers. (<a href={src("reader.ts")}>reader.ts</a>)</li>
        <li><strong>Lay the text over the ink.</strong> Dynamic programming finds the cheapest way to give every letter of the known text its pieces, in order, line by line. (<a href={src("align.ts")}>align.ts</a>)</li>
        <li><strong>Cut what touches.</strong> For each letter a third network (310,000 weights, {KB.cutter} KB) looks at 48 × 48 spots around it and says which ink belongs to the letter. Its cut counts only if the readers find the letter better afterwards than before. (<a href={src("cut.ts")}>cut.ts</a>)</li>
        <li><strong>Trace the outlines</strong> from the full photo. (<a href={src("trace.ts")}>trace.ts</a>)</li>
        <li><strong>Decide what to ask.</strong> 150 small decision trees look at each letter once more: how sure the networks were, whether its neighbours in the text were found, how much ink around it belongs to nothing. Letters that are not certain enough are shown to the visitor. (<a href={src("sure.ts")}>sure.ts</a>)</li>
      </ol>
      <p>The networks run in a Web Worker, in TypeScript and a little WebAssembly, without a machine learning library. On a laptop a photo takes two to three seconds. On a slow processor it was about seven. A difficult photo is read in several ways and can take a minute or more on a phone.</p>

      <h2>One network checks the other</h2>
      <p>A network that cuts will always cut something, also where nothing needs cutting. The readers were trained separately, so they make a good judge of its work. If they don’t find the new letter better, the old one stays.</p>

      <h2>What the networks learned from</h2>
      <p>The first reader learned from 40 people who wrote on a tablet. The second also learned from 33 people who wrote joined up, from 153 who filled in forms with a pen, and from about 1,150 pages of ordinary handwriting. Where we had the strokes of the pen, we drew them again with other pens, papers, light and camera angles, so that every example came with its right answer.</p>
      <p>The ordinary pages had no right answers, only their text. So the app labelled them itself: it laid the known text over the ink, as it does with your photo, and only the letters it was sure of became examples. All of this is <Link href="/about/#credits">openly licensed data</Link>. In every collection some people were kept back for testing.</p>

      <h2>Mistakes that taught me something</h2>
      <ul>
        <li><strong>A rule that is mostly right still ruins whole photos.</strong> Should a pencil stroke be followed where it fades? Is a loose row of dots a line of its own? Whatever I decided, some pages fell apart. Now the app reads a difficult page both ways and keeps the reading that fits the known text better. On the 274 photos I develop with, changes of this kind halved the wrong letters, from 428 to 202 of 21,920, with the same networks as before.</li>
        <li><strong>Look at the worst photo, not at the average.</strong> In my first public test 108 of 4,800 characters were wrong, and 71 of those came from a single photo. The average hid that. Since then I sort by photo, open the worst one, and find out why.</li>
        <li><strong>The made-up photos were too tidy.</strong> They had short, separate pieces of writing in neat rows, and the app always knew which way was up. Then I tried scanned letters by other people, and it read 7 of 169 lying on their side. The app compared rows with columns using two different measures, and joined-up words are wide. Measuring both the same way fixed it. No network was at fault.</li>
        <li><strong>No result is a result.</strong> One clear photo out of 95 gave no font at all, and the test program had left it out without a word. A shadow had cut the sheet in three, and the app took only the bright part for paper. Such a photo now counts as 80 mistakes. With the fault corrected, all {SIX.photos} photos of the next test gave a font.</li>
        <li><strong>A test can be wrong too.</strong> My program for comparing finished fonts first called good letters wrong, because it did not expect a font to even out the height of letters. I only noticed because it disagreed with an older test.</li>
        <li><strong>Being sure means little.</strong> When a page of joined-up writing is upside down, the readers can be just as sure of themselves. The known text is the better witness: if it doesn’t fit, the app turns the page and tries again.</li>
      </ul>

      <h2>How good is it?</h2>
      <p>On {SIX.photos} test photos, made by computer from the pen strokes of 20 people whom the networks never learned from (we tuned the app on other photos of their writing), {share(SIX.right, SIX.characters)} of the characters were right, and {SIX.perfect} fonts had no mistake. Small letters in thick marker still go wrong, and joined-up writing is hit and miss: on three real pages 61 of 64 characters were right, 53 of 65 and 53 of 65.</p>
      <Picture src="/tests/worst.webp" size={[1000, 520]} alt="Six small lines written with a thick marker. Many letters are only blots.">The worst of the {SIX.photos} photos: 51 of 80 characters right. The app asked about all the others.</Picture>
      <p>All numbers, with nine other free tools, are in the <Link href="/accuracy/">test results</Link>.</p>

      <h2>Who made this</h2>
      <p>I’m <a href={MAKER.url}>{MAKER.name}</a>, an AI engineer. I build agents and the tests that show whether they work. If you have a problem like this one, <a href={MAKER.url}>write to me</a>. The <a href={CODE}>source code</a> of this project is open under the MIT licence.</p>
      <p><Link href="/make/">Try it with your own handwriting</Link></p>
    </TextPage>
  );
}
