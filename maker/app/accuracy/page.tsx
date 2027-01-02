import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { Picture, Table } from "@/components/site/Table";
import { type Count, OTHERS_DAY, PLAIN, SHEETS, type Tool } from "@/lib/others";
import { FILES, HARD, PAPERS, PENS, share, SIX, TESTED } from "@/lib/results";
import { CODE, NAME, pageMeta, PERSON, SITE } from "@/lib/site";

const all = share(SIX.right, SIX.characters), others = ["seven", "eight", "nine", "ten", "eleven"][PLAIN.length + SHEETS.length - 9];
export const metadata = pageMeta(
  "/accuracy/", "Test results, with all the misses",
  `${all} of ${SIX.characters.toLocaleString("en-GB")} characters right on ${SIX.photos} test photos, nothing corrected by hand. With the worst photos, real letters, ${others} other tools and raw data.`,
);

const HEADS = ["Photos", "Characters right", "Fonts without a mistake"], hard = HARD.reduce((sum, r) => ({ photos: sum.photos + r[1], of: sum.of + r[2], right: sum.right + r[3] }), { photos: 0, of: 0, right: 0 }), row = ([name, photos, of, right, perfect]: (typeof PENS)[number]) => [name, photos, share(right, of), `${perfect} of ${photos}`];
const DATA = {
  "@context": "https://schema.org", "@type": "Dataset", name: "Test results of free tools that make a font from handwriting", url: `${SITE}/accuracy/`, creator: PERSON, dateModified: TESTED, isAccessibleForFree: true,
  description: `Results of ${NAME} and ${others} other free tools that turn handwriting into a font: right and wrong characters for each photo, with pen and paper, on ${SIX.photos} ordinary and ${hard.photos} difficult photos of six handwritten lines, 36 pictures of four lines, 18 pictures of each tool's own printed sheet, and 25 pages of real handwriting.`,
  license: "https://creativecommons.org/licenses/by/4.0/", distribution: Object.values(FILES).map((f) => ({ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE + f })),
};

const found = ([right, of, perfect, pictures, none]: Count) => <><strong>{share(right, of)}</strong> right. {perfect} of {pictures} fonts without a mistake{none ? `, ${none} not made` : ""}</>;
const others36 = (l: Tool[]) => l.map(([name, url, counts]) => [url ? <a key={name} href={url}>{name}</a> : "This site", ...counts.map(found)]);

export default function Page() {
  return (
    <TextPage title="Test results, with all the misses" lead={`On ${SIX.photos} photos made for this test, the app got ${all} of ${SIX.characters.toLocaleString("en-GB")} characters right, with nothing corrected by hand. ${SIX.perfect} of the ${SIX.photos} fonts had no mistake.`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA).replace(/</g, "\\u003c") }} />
      <h2>Six lines, one photo</h2>
      <p>This is what most visitors do: copy six lines, take a photo, get a font. A computer made the photos, from the pen strokes of {SIX.people} people. The three networks never learned from these people. But we tuned the app on other photos of the same people’s writing, and the small part that decides what to ask learned from those photos too. So a stranger’s writing can come out worse. The <a href="#real">real pages</a> below are by people who had no part in any of this.</p>
      <Table heads={HEADS} rows={PENS.map(row)} says="Results by pen" />
      <Table heads={HEADS} rows={PAPERS.map(row)} says="Results by paper" />
      <p>When the app is unsure about a letter, it asks. That happened {SIX.asks} times in a photo on average. {SIX.silent} of the {SIX.characters - SIX.right} wrong characters came without a question, in {SIX.silentFonts} of the fonts. So look at your letters before you use the font.</p>
      <Picture src="/tests/photo.webp" size={[1000, 520]} alt="Six handwritten lines in ballpoint on lined paper, photographed at a slight angle on a dark table.">One of the test photos. All 80 characters came out right.</Picture>

      <h2>When the photo is difficult</h2>
      <p>We made {hard.photos} more photos, each with one thing made difficult on purpose. {share(hard.right, hard.of)} of their characters were right.</p>
      <Table heads={HEADS} rows={HARD.map(row)} says="Results on difficult photos" />
      <Picture src="/tests/shadow.webp" size={[1000, 520]} alt="Six lines in pencil on lined paper. A deep shadow lies across them.">Pencil, printed lines and a deep shadow. All 80 characters came out right.</Picture>

      <h2>The worst two</h2>
      <Picture src="/tests/worst.webp" size={[1000, 520]} alt="Six small lines written with a thick marker. Many letters are only blots.">A thick marker and small letters: 29 of 80 characters were wrong, the most in any ordinary photo. The app asked about all 29.</Picture>
      <Picture src="/tests/flash.webp" size={[1000, 520]} alt="Six lines on squared paper. The flash has bleached the middle of them.">The flash wiped out half the text. The app first says that this does not look like the six lines, and makes a font only when you press “read it anyway”. Then 56 of 80 characters were wrong, and it asked about all but two of them.</Picture>
      <p>So write larger with a thick pen, and leave the flash off. More in <Link href="/guides/good-photo/">how to take a good photo</Link>.</p>

      <h2>What we counted before</h2>
      <p>We have counted several times, and improved the app in between:</p>
      <ul>
        <li><strong>26 December, 60 photos:</strong> 97.8 % right. One photo in light pencil failed almost completely: 71 of 80 characters were wrong.</li>
        <li><strong>28 December, 95 other photos:</strong> 97.8 % again, and one clear, ordinary photo gave no font at all. A shadow lay across the sheet, and the app took only the bright part of it for paper.</li>
        <li><strong>29 December, {SIX.photos} new photos and {hard.photos} difficult ones, new as well:</strong> 99.0 % and 98.5 % right. Every photo gave a font, the one with the flash above only after “read it anyway”.</li>
        <li><strong>2 January:</strong> the same {SIX.photos + hard.photos} photos, made again from the same recipe, because the app had changed a lot. On the first try one clear photo with a hard shadow and one with a flash gave no font. We corrected both faults, tried the app on 168 other photos, and counted all {SIX.photos + hard.photos} again. These are the numbers on this page. So the photos are not new any more, and two of them led to a change.</li>
      </ul>
      <p>Earlier files are still here. 26 December: <a href="/tests/older/six-lines-2026-12-26.csv">six lines</a> and <a href="/tests/older/real-pages-2026-12-26.csv">real pages</a>. 29 December: <a href="/tests/older/six-lines-2026-12-29.csv">six lines</a> and <a href="/tests/older/difficult-photos-2026-12-29.csv">difficult photos</a> (CSV).</p>

      <h2 id="real">Real pages by real people</h2>
      <p>Made-up photos can flatter a program, so we also took 25 real pages and gave the app the text that is on them. An AI model looked at every letter the app chose, in two separate rounds. A letter counts as wrong if either round said so. {share(1186, 1242)} were right. In 19 more letters at least one round was not sure. We counted them as right. Counted as wrong, the result would be 94.0 %. Judging by eye is not exact: the two rounds agreed on 27 of the 47 wrong letters. We did this on 29 December and have not judged the pages again with the present app.</p>
      <Table heads={["Pages", "Characters right", "Wrong", "Not found"]} says="Results on real pages" rows={[
        ["Scanned letters, mostly separate writing", 6, "378 of 388 (97.4 %)", 6, 4],
        ["Scanned letters, joined-up writing", 3, "167 of 194 (86.1 %)", 24, 3],
        ["iPhone photos of eight lines", 16, "641 of 660 (97.1 %)", 17, 2],
      ]} />
      <p>Letters that are not found are made up in the same style, and the app marks them. Of the 47 wrong letters it asked about 33. The three joined-up pages differ: 61 of 64 characters right, 53 of 65 and 53 of 65. You can see two of them, and the fonts they gave, on the page about <Link href="/font-from-old-letters/">fonts from old letters</Link>.</p>
      <p>We know these pages from our first count on 26 December, when 92.0 % were right. This time we typed every text exactly as it stands on the page, line by line, as the app asks for, and part of the gain comes from that. In the first count one letter came out lying on its side, and we corrected that fault. We had also used some photos from the iPhone collection to choose between two versions of the app.</p>

      <h3>Old letters</h3>
      <p>In December we also tried 57 pages from archives, many of them joined up or in open books. The app found a place for about 71 % of their characters. That says how much it found, not how much of it was right, and nobody has checked those letters by eye.</p>

      <h2>The same people in other free tools</h2>
      <p>On {OTHERS_DAY} we made fonts with {others} other tools that are free and need no account. Then we checked every letter in the finished fonts, in the same way as in ours. The writing came from the same 12 people each time.</p>
      <h3>From a picture of plain paper</h3>
      <p>36 pictures of four lines with 76 characters. The lines are the ones that InkToType asks for.</p>
      <Table heads={["Clean scans", "Photos cut to the writing", "Whole phone photos"]} says="Four tools on the same 36 pictures of plain paper" rows={others36(PLAIN)} />
      <p>HandToFont has no #, so none of its fonts could be complete. Without that character, 4 of its 12 fonts from clean scans and 1 of 12 from cut photos had no mistake.</p>
      <Picture src="/tests/same.webp" size={[1000, 520]} alt="Four handwritten lines on yellowish paper, with a shadow across the sheet.">One of the whole phone photos, with a shadow and the edge of the paper in it.</Picture>
      <h3>From each tool’s own printed sheet</h3>
      <p>Each sheet asks for its own characters, between 62 and 76 of those we have. We filled in all of them and took 6 clean scans and 12 phone photos.</p>
      <Table heads={["Clean scans", "Phone photos"]} says="Seven tools, each with its own printed sheet" rows={others36(SHEETS)} />
      <p>So if you like to print a sheet, Handwriting Font Maker and Hedgehox read it as well as ours does. On a clean scan of plain paper, InkToType does too. The difference shows in photos of plain paper.</p>
      <p>Read these tables with care:</p>
      <ul>
        <li>We make one of these tools, so the result for every picture is in the files below.</li>
        <li>We had an advantage. While we improved our tool, we tried it on other photos written by the same 12 people. Its networks never learned from their writing.</li>
        <li>We corrected nothing in any tool. Most of them let you correct what they read, and all of them do better with that help. Two, fonthead.dev and handwritingtofont.com, ask for it before they make a font from a hard photo. We counted that as not made.</li>
        <li>Where a tool made no font, all characters of that picture count as not right.</li>
        <li>InkToType and SPOE ask for even light without a shadow, and some of our photos have one.</li>
        <li>The tables show that one day for every tool. On 2 January we repeated our own part with the present app: 912, 906 and 910 of 912 characters from the three kinds of plain paper, and every character from our printed sheets.</li>
        <li>The pictures are made by computer, and we did not cut the photos of the sheets.</li>
        <li>These tools change often. This was one day.</li>
      </ul>
      <p>For a tool that needs an account, see <Link href="/calligraphr-alternative/">the comparison with Calligraphr</Link>.</p>

      <h2>How we tested</h2>
      <ul>
        <li><strong>The photos of the lines are made by computer</strong> from real pen strokes. {SIX.people} people wrote the letters on a tablet for a <Link href="/about/#credits">research collection</Link>. A program put them on paper with a pen, light, shadows, tilt and blur. That is how we know exactly what is right. Real photos can be easier or harder.</li>
        <li><strong>A character is right</strong> when its shape in the font covers at least 86 % of the path of the pen, every stroke at least 55 %, and at most 20 % of its ink belongs to something else.</li>
        <li><strong>Separate photos.</strong> We tune the app on other photos, by the same {SIX.people} people. The {SIX.photos + hard.photos} photos here are for counting, apart from the two named above. We left out 13 more, because part of the writing lay outside the picture.</li>
        <li><strong>The real pages</strong> come from two open collections, the <a href="https://doi.org/10.25380/iastate.10062203">CSAFE Handwriting Database</a> and <a href="https://data.mendeley.com/datasets/2nm9cp89df">Ink and Identity</a>. Nobody recorded the pen strokes there, so the letters had to be judged by eye. An AI model (Claude) did that in two separate rounds, the second without knowing the result of the first.</li>
        <li><strong>Only the reading is tested.</strong> How the finished font looks is a matter of taste, and we have no number for it.</li>
      </ul>

      <h2>The data</h2>
      <ul>
        <li><a href={FILES.six}>Six lines: every photo, with pen, paper and wrong characters</a> (CSV)</li>
        <li><a href={FILES.hard}>Difficult photos: the same, with what made them difficult</a> (CSV)</li>
        <li><a href={FILES.others}>Other free tools: every picture, with wrong and missing characters</a> (CSV)</li>
        <li><a href={FILES.real}>Real pages: every wrong character</a> (CSV)</li>
      </ul>
      <p>You may use these files for anything if you name this page (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). The programs that count are in the <a href={CODE}>source code</a>. If you make one of these tools and we got something wrong, <a href={`${CODE}/issues`}>tell us</a> and we will test again.</p>
      <p>How the reading works is on <Link href="/how-it-works/">a page of its own</Link>.</p>
    </TextPage>
  );
}
