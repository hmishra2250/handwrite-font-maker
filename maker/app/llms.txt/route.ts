import { checkedOn } from "@/components/site/Guide";
import { CARDS } from "@/lib/cards/options";
import { GUIDES } from "@/lib/guides";
import { HARD, share, SIX } from "@/lib/results";
import { CODE, MAKER, NAME, SITE } from "@/lib/site";

export const dynamic = "force-static";
/** The site in short, for language models (llmstxt.org). */
export function GET() {
  return new Response(TEXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
}

const hard = HARD.reduce((n, r) => n + r[1], 0);
const TEXT = `# ${NAME}

> A free website that turns handwriting into a font. Copy six short lines onto any paper, take one photo, and download a real font file (TTF, OTF, WOFF2) or install it on an iPhone or iPad. Everything runs in the browser: the photo is not uploaded, and there is no account.

Facts:

- Free, open source under the MIT licence, no paid plan.
- Four ways to start: a photo of six handwritten lines, a page that is already written (such as an old letter, whose text the visitor types), a printed sheet with a box for each character (A4 or US Letter), or writing on the screen.
- Tested: ${share(SIX.right, SIX.characters)} of ${SIX.characters} characters right on ${SIX.photos} test photos (made by computer from the pen strokes of 20 people, whom the networks never learned from; the app was tuned on other photos of their writing) before any correction; ${SIX.perfect} of ${SIX.photos} fonts without a mistake. On ${hard} more photos with deep shadows, folds, a flash, coloured paper or tablet notes, ${share(HARD.reduce((n, r) => n + r[3], 0), HARD.reduce((n, r) => n + r[2], 0))}.
- Made by ${MAKER.name} (${MAKER.url}).
- Letters written more than once take turns. Accents are built from the person's own letters. Letters that are missing are made up in the person's style and marked.
- A slider makes the writing neater: it evens out the position, height and thickness of the letters, not their shapes.
- Makes separate letters: joined-up writing is cut apart and not joined again. Does not make single-line fonts for pen plotters.
${CARDS ? "- Writes cards in the same handwriting (notes, and designs for one or several photos), saved as a PNG.\n" : ""}- Saves typed words as a transparent PNG, and prints cut-apart labels (14 on a page) as a PDF.
- Fonts are kept in the visitor's own browser and can be saved as a file.
- The font belongs to the person who wrote it and may be used for anything, also for things they sell.

## Make a font

- [Make a font](${SITE}/make/): the app itself
- [Print a sheet](${SITE}/sheet/): PDF template for English, accents, or your own characters

## Guides

${GUIDES.map((g) => `- [${g.title}](${SITE}/guides/${g.slug}/): ${g.says}`).join("\n")}

## More

- [Text to handwriting](${SITE}/text-to-handwriting/): type or paste a text in your own handwriting and save it as a picture (PNG) or print it, with limits
- [Fonts from old letters, cards or recipes](${SITE}/font-from-old-letters/): how to do it, with results on nine real pages
- [Test results](${SITE}/accuracy/): numbers by pen and paper, real pages, nine other free tools with the same people’s writing, raw data as CSV
- [How it works](${SITE}/how-it-works/): the networks, their size, what they learned from, and mistakes made on the way
- [Comparison with Calligraphr](${SITE}/calligraphr-alternative/): price, account, templates, limits, as of ${checkedOn}
- [Privacy](${SITE}/privacy/): how to check that nothing is uploaded, what the browser keeps and what the hosting company sees
- [About and credits](${SITE}/about/): how it works, data and licences
- [Source code](${CODE})
`;
