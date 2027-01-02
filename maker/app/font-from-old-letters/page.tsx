import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { Picture, Table } from "@/components/site/Table";
import { TESTED } from "@/lib/results";
import { NAME, pageMeta, PERSON, SITE } from "@/lib/site";

const TITLE = "Make a font from old letters, cards or recipes", SAYS = "Turn the handwriting of a parent or grandparent into a font from a page they already wrote. Free, and the photo stays on your device. With real results.";
export const metadata = pageMeta("/font-from-old-letters/", TITLE, SAYS);
const DATA = { "@context": "https://schema.org", "@type": "Article", headline: TITLE, description: SAYS, url: `${SITE}/font-from-old-letters/`, dateModified: TESTED, author: PERSON, publisher: { "@type": "Organization", name: NAME, url: SITE }, image: `${SITE}/tests/words-w0080.webp` };

export default function Page() {
  return (
    <TextPage title={TITLE} lead="Somebody’s handwriting is on a letter, a card or a recipe, and they cannot fill in a sheet for you any more. One page they wrote can be enough. You type what it says, and the app finds the letters.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA).replace(/</g, "\\u003c") }} />
      <Picture soon src="/tests/letter-w0080.webp" size={[1100, 447]} alt="Lines of slanted, joined-up handwriting on white paper. They begin: Our London business is good, but Vienna and Berlin are quiet.">The start of a page that was scanned for a research collection. The app had never seen this person’s writing.</Picture>
      <Picture soon src="/tests/words-w0080.webp" size={[1100, 412]} alt="In the same handwriting: Dear Anna, the jam was lovely, thank you! We’ll visit on Sunday, July 14, and bring a box of quinces. Love, Kim">New words in the font made from that page. Nothing was mended by hand. The page had no exclamation mark, so the app made one up.</Picture>
      <p className="mt-8!"><Link href="/make/" className="button">Make a font</Link></p>

      <h2>How to do it</h2>
      <ol>
        <li><strong>Choose a page</strong> with clear ink, where most letters stand apart. Three lines or more are best. Leave out lines with crossed-out words.</li>
        <li><strong>Take a photo in daylight</strong>, straight from above, so that the writing fills the picture. Take one page at a time, not an open book or a letter folded out to two pages. A scan works too.</li>
        <li>Under <Link href="/make/">Make a font</Link>, choose <strong>Use a page you have already written</strong>. Type what the page says, line by line, with its mistakes. The first three lines are enough, but more lines give you more letters.</li>
        <li><strong>Check the letters</strong> the app asks about. If one is wrong, open it and choose another, or write it yourself.</li>
        <li><strong>Add another page</strong> if you have one. At the end of the Letters tab, choose <strong>Add a page that says something else</strong>. Its letters join the same font.</li>
      </ol>
      <p>Letters that are on none of the pages are made up in the same style, and the app marks them. They are a guess, not your mother’s own Q. A second card may have the real one.</p>

      <h2>What works, and what does not</h2>
      <p>We tried nine scanned pages by nine people whose writing the app had not learned from. All had the same text, and we mended nothing.</p>
      <Table heads={["Characters right", "Wrong", "Not found"]} says="Results on nine letters" rows={[
        ["Mostly separate letters, six people", "378 of 388", 6, 4],
        ["Joined up, the page above", "61 of 64", 3, 0],
        ["Joined up, second person", "53 of 65", 10, 2],
        ["Joined up, third person", "53 of 65", 11, 1],
      ]} />
      <Picture src="/tests/letter-w0130.webp" size={[1100, 306]} alt="Four lines of small, flowing, joined-up handwriting.">The third person’s page, the hardest of the nine.</Picture>
      <Picture src="/tests/words-w0130.webp" size={[1100, 399]} alt="The same greeting to Anna in the third person’s font. An a sticks to every n, so that Anna looks like Aanana.">The font from it, before any mending. The n and the m each have a neighbour stuck to them. The app asked about all 11 wrong letters.</Picture>
      <ul>
        <li><strong>Separate letters</strong>, even untidy ones, usually work the first time.</li>
        <li><strong>Joined-up writing</strong> is a matter of luck. Expect to mend some letters. The font does not join them again.</li>
        <li><strong>Old letters are harder.</strong> The nine pages above are clean scans on white paper. On 57 pages from archives, many joined up or in open books, the app found a place for about 71 % of the characters. We have not checked how many of those are right. Yellowed or pale paper alone made little difference when we aged nine pages by computer, until the ink was nearly gone.</li>
      </ul>
      <p>All counts are in the <Link href="/accuracy/">test results</Link>.</p>

      <h2>If they can still write a little</h2>
      <p>Ask for six short lines on any paper. That is all the app needs for a complete font, and it takes a few minutes. The lines can be written in several sittings. If holding a pen is hard, one line is a start, and old letters can supply the rest.</p>

      <h2>Keep it safe</h2>
      <ul>
        <li>Under Download, save <strong>Your work as a file</strong> as well as the font. With it you can add pages or mend letters years from now.</li>
        <li>Keep the scan of the letter too. A font has the shapes of the letters, but not the way they stood on that page.</li>
        <li>The photo never leaves your device. <Link href="/privacy/">How you can check that yourself</Link>.</li>
        <li>Please don’t use the font to sign for somebody, or to pass off new words as theirs.</li>
      </ul>
      <p>The finished font works in <Link href="/guides/word-and-google-docs/">Word</Link>, in <Link href="/guides/canva/">Canva</Link>, on an <Link href="/guides/iphone-and-ipad/">iPad</Link> and with a <Link href="/guides/cricut/">Cricut</Link>. Or type your words here and save them as a picture.</p>
      <p className="text-soft">The pages shown here are from the <a href="https://doi.org/10.25380/iastate.10062203">CSAFE Handwriting Database</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. We cut them to the first lines and made fonts from them.</p>
    </TextPage>
  );
}
