import { checkedOn } from "@/components/site/Guide";
import { share, SIX } from "@/lib/results";
import { CODE, MAKER, NAME, SITE } from "@/lib/site";

export const dynamic = "force-static";
/** The site in short, for language models (llmstxt.org). */
export function GET() {
  return new Response(TEXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
}

const TEXT = `# ${NAME}

> A free website that turns handwriting into a font. Copy six short lines onto any paper, take one photo, and download a real font file (TTF, OTF, WOFF2) or install it on an iPhone or iPad. Everything runs in the browser: the photo is not uploaded, and there is no account.

Facts:

- Free, open source under the MIT licence, no paid plan.
- Four ways to start: a photo of six handwritten lines, a page that is already written (such as an old letter, whose text the visitor types), a printed sheet with a box for each character (A4 or US Letter), or writing on the screen.
- Tested: ${share(SIX.right, SIX.characters)} of ${SIX.characters} characters right on ${SIX.photos} new test photos (made by computer from the pen strokes of 20 people) before any correction; ${SIX.perfect} of ${SIX.photos} fonts without a mistake.
- Made by ${MAKER.name} (${MAKER.url}).
- Letters written more than once take turns. Accents are built from the person's own letters. Letters that are missing are made up in the person's style and marked.
- A slider makes the writing neater: it evens out the position, height and thickness of the letters, not their shapes.
- Makes separate letters: joined-up writing is cut apart and not joined again. Does not make single-line fonts for pen plotters.
- Fonts are kept in the visitor's own browser and can be saved as a file.
- The font belongs to the person who wrote it and may be used for anything, also for things they sell.

## Make a font

- [Make a font](${SITE}/make/): the app itself
- [Print a sheet](${SITE}/sheet/): PDF template for English, accents, or your own characters

## Guides

- [Take a good photo of your handwriting](${SITE}/guides/good-photo/): pen, paper, distance, and what to do if a photo cannot be read
- [Why a handwriting font looks fake, and what helps](${SITE}/guides/letters-that-look-written/): repeated letters, joined-up writing, accents, spacing, neatness
- [Install your handwriting font on Windows](${SITE}/guides/windows/)
- [Install your handwriting font on a Mac](${SITE}/guides/mac/)
- [Use your handwriting font on an iPhone or iPad](${SITE}/guides/iphone-and-ipad/): installation, Pages, Keynote, Goodnotes, Procreate
- [Use your handwriting font on Android](${SITE}/guides/android/): which apps open a font file and which do not
- [Use your handwriting font in Word and Google Docs](${SITE}/guides/word-and-google-docs/): settings in Word, sending a document, a way around for Google Docs
- [Use your handwriting font in Canva](${SITE}/guides/canva/): plans, upload, the free plan
- [Use your handwriting font in Cricut Design Space](${SITE}/guides/cricut/): cutting, welding, and why a pen draws outlines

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
