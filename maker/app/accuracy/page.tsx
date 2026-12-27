import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { Picture, Table } from "@/components/site/Table";
import { type Count, OTHERS_DAY, PLAIN, SHEETS, type Tool } from "@/lib/others";
import { FILES, PAPERS, PENS, share, SIX, TESTED } from "@/lib/results";
import { CODE, NAME, pageMeta, PERSON, SITE } from "@/lib/site";

const all = share(SIX.right, SIX.characters), others = ["seven", "eight", "nine", "ten", "eleven"][PLAIN.length + SHEETS.length - 9];
export const metadata = pageMeta(
  "/accuracy/", "Test results, with all the misses",
  `${all} of ${SIX.characters.toLocaleString("en-GB")} characters right on ${SIX.photos} test photos, nothing corrected by hand. With the photo that failed, real letters, ${others} other tools and raw data.`,
);

const HEADS = ["Photos", "Characters right", "Fonts without a mistake"], row = ([name, photos, of, right, perfect]: (typeof PENS)[number]) => [name, photos, share(right, of), `${perfect} of ${photos}`];
const DATA = {
  "@context": "https://schema.org", "@type": "Dataset", name: "Test results of free tools that make a font from handwriting", url: `${SITE}/accuracy/`, creator: PERSON, dateModified: TESTED, isAccessibleForFree: true,
  description: `Results of ${NAME} and ${others} other free tools that turn handwriting into a font: right and wrong characters for each photo, with pen and paper, on ${SIX.photos} photos of six handwritten lines, 36 pictures of four lines, 18 pictures of each tool's own printed sheet, and 25 pages of real handwriting.`,
  license: "https://creativecommons.org/licenses/by/4.0/", distribution: Object.values(FILES).map((f) => ({ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE + f })),
};

const found = ([right, of, perfect, pictures, none]: Count) => <><strong>{share(right, of)}</strong> right. {perfect} of {pictures} fonts without a mistake{none ? `, ${none} not made` : ""}</>;
const others36 = (l: Tool[]) => l.map(([name, url, counts]) => [url ? <a key={name} href={url}>{name}</a> : "This site", ...counts.map(found)]);

export default function Page() {
  return (
    <TextPage title="Test results, with all the misses" lead={`On ${SIX.photos} photos it had never seen, the app got ${all} of ${SIX.characters.toLocaleString("en-GB")} characters right, with nothing corrected by hand. ${SIX.perfect} of the ${SIX.photos} fonts had no mistake. One photo failed completely.`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA).replace(/</g, "\\u003c") }} />
      <h2>Six lines, one photo</h2>
      <p>This is what most visitors do: copy six lines, take a photo, get a font. We tested it with the writing of {SIX.people} people whom the app had not learned from. A computer made the photos from their pen strokes.</p>
      <Table heads={HEADS} rows={PENS.map(row)} says="Results by pen" />
      <Table heads={HEADS} rows={PAPERS.map(row)} says="Results by paper" />
      <p>When the app is unsure about a letter, it asks. That happened {SIX.asks} times in a photo on average. {SIX.silent} of the {SIX.characters - SIX.right} wrong characters came without a question, in {SIX.silentFonts} of the fonts. So look at your letters before you use the font.</p>
      <Picture src="/tests/photo.webp" size={[1000, 520]} alt="Six handwritten lines in ballpoint on lined paper, photographed at a slight angle on a dark table.">One of the test photos. All 80 characters came out right.</Picture>

      <h2>The photo that failed</h2>
      <Picture src="/tests/failed.webp" size={[1000, 520]} alt="Small, light pencil writing on dark lined paper in dim light.">You can read this one. The app could not: 71 of 80 characters were wrong, and it asked about 67 of them.</Picture>
      <p>Small, light pencil between dark printed lines is still too hard. Without this photo the result would be {share(SIX.right - 9, SIX.characters - 80)}. If your photo looks like this, use a darker pen or paper without lines. More in <Link href="/guides/good-photo/">how to take a good photo</Link>.</p>

      <h2>Real pages by real people</h2>
      <p>Made-up photos can flatter a program, so we also took 25 real pages and gave the app the text that is on them. Every letter the app chose was judged by eye, twice, and it counts as wrong if either judge said so.</p>
      <Table heads={["Pages", "Characters right", "Wrong", "Not found"]} says="Results on real pages" rows={[
        ["Scanned letters, mostly separate writing", 6, "381 of 388 (98.2 %)", 3, 4],
        ["Scanned letters, joined-up writing", 3, "160 of 194 (82.5 %)", 26, 8],
        ["iPhone photos of eight lines", 16, "628 of 688 (91.3 %)", 27, 33],
      ]} />
      <p>Letters that are not found are made up in the same style, and the app marks them. Of the 56 wrong letters it asked about 36. The three joined-up pages differ a lot: 63 of 64 characters right, 54 of 65 and 43 of 65. You can see two of them, and the fonts they gave, on the page about <Link href="/font-from-old-letters/">fonts from old letters</Link>.</p>
      <p>One of the scanned letters first came out lying on its side. We corrected that fault in the app and counted again. We had used some photos from the iPhone collection earlier, to choose between two versions of the app.</p>

      <h2>The same people in other free tools</h2>
      <p>On {OTHERS_DAY} we made fonts with {others} other tools that are free and need no account. Then we checked every letter in the finished fonts, in the same way as in ours. The writing came from the same 12 people each time.</p>
      <h3>From a picture of plain paper</h3>
      <p>36 pictures of four lines with 76 characters. The lines are the ones that InkToType asks for.</p>
      <Table heads={["Clean scans", "Photos cut to the writing", "Whole phone photos"]} says="Four tools on the same 36 pictures of plain paper" rows={others36(PLAIN)} />
      <Picture src="/tests/same.webp" size={[1000, 520]} alt="Four handwritten lines on yellowish paper, with a shadow across the sheet.">One of the whole phone photos, with a shadow and the edge of the paper in it.</Picture>
      <h3>From each tool’s own printed sheet</h3>
      <p>Each sheet asks for its own characters, between 62 and 76 of those we have. We filled in all of them and took 6 clean scans and 12 phone photos.</p>
      <Table heads={["Clean scans", "Phone photos"]} says="Seven tools, each with its own printed sheet" rows={others36(SHEETS)} />
      <p>So if you like to print a sheet, Handwriting Font Maker and Hedgehox read it as well as ours does. On a clean scan of plain paper, InkToType does too. The difference shows in photos of plain paper.</p>
      <p>Read these tables with care:</p>
      <ul>
        <li>We make one of these tools, so the result for every picture is in the files below.</li>
        <li>We had an advantage. While we improved our tool, we tried it on other photos written by the same 12 people. Its networks never learned from their writing.</li>
        <li>We corrected nothing in any tool. Most of them let you correct what they read, and all of them do better with that help. Two ask for it before they make a font from a hard photo. We counted that as not made.</li>
        <li>The pictures are made by computer, and we did not cut the photos of the sheets.</li>
        <li>These tools change often. This was one day.</li>
      </ul>
      <p>For a tool that needs an account, see <Link href="/calligraphr-alternative/">the comparison with Calligraphr</Link>.</p>

      <h2>How we tested</h2>
      <ul>
        <li><strong>The photos of the lines are made by computer</strong> from real pen strokes. {SIX.people} people wrote the letters on a tablet for a <Link href="/about/#credits">research collection</Link>. A program put them on paper with a pen, light, shadows, tilt and blur. That is how we know exactly what is right. Real photos can be easier or harder.</li>
        <li><strong>A character is right</strong> when its shape in the font covers at least 86 % of the path of the pen, every stroke at least 55 %, and at most 20 % of its ink belongs to something else.</li>
        <li><strong>New photos.</strong> We had tuned the app on 54 older photos, where it gets 98.7 %. The 60 photos here were made afterwards and used for nothing but this count.</li>
        <li><strong>The real pages</strong> come from two open collections, the <a href="https://doi.org/10.25380/iastate.10062203">CSAFE Handwriting Database</a> and <a href="https://data.mendeley.com/datasets/2nm9cp89df">Ink and Identity</a>. Nobody recorded the pen strokes there, so the letters had to be judged by eye. An AI model (Claude) did that in two separate rounds, the second without knowing the result of the first.</li>
        <li><strong>Only the reading is tested.</strong> How the finished font looks is a matter of taste, and we have no number for it.</li>
      </ul>

      <h2>The data</h2>
      <ul>
        <li><a href={FILES.six}>Six lines: every photo, with pen, paper and wrong characters</a> (CSV)</li>
        <li><a href={FILES.others}>Other free tools: every picture, with wrong and missing characters</a> (CSV)</li>
        <li><a href={FILES.real}>Real pages: every wrong character</a> (CSV)</li>
      </ul>
      <p>You may use these files for anything if you name this page (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). The programs that count are in the <a href={CODE}>source code</a>. If you make one of these tools and we got something wrong, <a href={`${CODE}/issues`}>tell us</a> and we will test again.</p>
      <p>How the reading works is on <Link href="/how-it-works/">a page of its own</Link>.</p>
    </TextPage>
  );
}
