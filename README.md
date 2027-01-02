# Handwrite Font Maker

Turns a photo of handwriting into a font (TTF, OTF and WOFF2). Copy six short lines onto any paper, take one photo, and type in your own handwriting. A page that is already written works too, if you type what it says.

Everything happens in your browser. There is no server that sees the photo, no account and nothing to pay. To check this, open the app, wait a few seconds, switch off the internet and make a font.

## Use the same handwriting again

Give your font a name. When you see **Saved in this browser**, you can return through **Open saved fonts** on the homepage. Pick a font to edit or use **Write a note** for a fresh card. If storage is unavailable, back up before leaving.

For another browser or device, choose **Save a backup**. Keep the .handwriting file private because it holds your font, a picture of the ink on your page (or of your printed sheet) and the text you typed. Choose **Open saved fonts** and **Open a backup** on the new device. Card drafts stay out of backups. Use TTF for typing in other apps.

[For developers](maker/docs/handoff.md) · [The card designs](maker/docs/card-library.md)

| The start of a scanned page | New words in the font made from it |
|---|---|
| ![Lines of slanted, joined-up handwriting. They begin: Our London business is good, but Vienna and Berlin are quiet.](maker/public/tests/letter-w0080.webp) | ![In the same handwriting: Dear Anna, the jam was lovely, thank you! We’ll visit on Sunday, July 14, and bring a box of quinces. Love, Kim](maker/public/tests/words-w0080.webp) |

Nothing was corrected by hand here. The page is from the [CSAFE Handwriting Database](https://doi.org/10.25380/iastate.10062203) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cut to its first lines.

## Write a card

Open **Make a card** on the typing sheet, or choose **Write a note** beside a saved font to skip scanning. Type a short message in your own handwriting, check the preview and save a PNG. On devices that support sharing files, Share opens the system share sheet with just that image. **Write another** keeps the design and size, then clears the words, photos and optional credit after confirmation.

- Choose Post (1080 × 1350) or Story (1080 × 1920). The limit is 280 characters. Shorter messages may still need trimming to fit. The editor flags missing characters and never cuts a word to make it fit.
- Browse [24 designs](maker/docs/card-library.md) by occasion. Ten are illustrated notes, eight use a single photo, and six are collages with two to six photos. Each JPG, PNG or WebP can be up to 30 MB and 50 megapixels. Adjust the crops or reorder photos before saving. Switching layouts keeps unused pictures in memory. Exports include only the visible crops.
- The “Made with” line starts off. Turn it on for the saved or shared image if you like. Printed cards, transparent writing and PDF parts are always clean.
- Closing the editor or reloading clears the draft. Only the last design used for a save or share is remembered for each font in this browser. Deleting the font clears that preference.

### Use the handwriting elsewhere

Choose **Use in Canva** on the typing sheet to download an editable TTF or transparent handwriting PNG, then import it into your destination. The maker includes instructions for Canva, Goodnotes, Procreate, Figma, Cricut, Office and Adobe Express. Font upload eligibility varies. The PNG works as a picture. Nobody else receives a file until you share or upload it.

In Cards, the experimental PDF keeps the art, visible photo crops and handwritten words as separate images. Importers can flatten or move them. Use the finished PNG for an exact copy.

For gift tags or product labels, type one label per line and choose **Print labels**. Print the PDF on plain A4 or US Letter at 100%. Cut on the guides for fourteen 90 × 35 mm labels per page.

### Choose a release at build time

Run the commands below from `maker/`. Rebuild to change the available features. The full library is the default.

| Build | Available cards |
|---|---|
| `npm run build` | All 24 designs |
| `NEXT_PUBLIC_CARDS=launch npm run build` | Thank you, Just because, Photo postcard and Birthday |
| `NEXT_PUBLIC_CARDS=core npm run build` | Thank you, Just because and Birthday with Post, save and supported sharing |
| `NEXT_PUBLIC_CARDS=off npm run build` | Font maker only |

Set any of `NEXT_PUBLIC_CARD_PHOTO`, `NEXT_PUBLIC_CARD_PRINT`, `NEXT_PUBLIC_CARD_STORY`, `NEXT_PUBLIC_CARD_CREDIT`, `NEXT_PUBLIC_CARD_LAYERS` or `NEXT_PUBLIC_CARD_REMEMBER` to `off` to omit that feature. Use the same environment when running browser tests. Run `node tools/card-examples.mjs` to regenerate the homepage illustrations and check each design against all six sample fonts, both sizes and both credit settings.

## How it works

The app knows what the page says, because you copied its lines or typed the text. So it only has to find out which ink is which letter.

1. Find the paper, straighten it, and remove shadows and printed lines ([paper.ts](maker/lib/photo/paper.ts), [ink.ts](maker/lib/photo/ink.ts)).
2. Two small networks give every group of ink pieces a chance for each character ([reader.ts](maker/lib/photo/reader.ts)).
3. Dynamic programming lays the known text over the ink, in order, line by line ([align.ts](maker/lib/photo/align.ts)).
4. A third network cuts apart letters that touch. A cut only counts if the first two read the letter better afterwards ([cut.ts](maker/lib/photo/cut.ts)).
5. Trace the outlines ([trace.ts](maker/lib/photo/trace.ts)), and ask the visitor about letters that are not certain enough ([sure.ts](maker/lib/photo/sure.ts)).
6. Make up missing letters in the same style ([lib/suggest](maker/lib/suggest)), work out spacing and accents ([lib/glyphs](maker/lib/glyphs)), and write the font files ([lib/font](maker/lib/font)).

The three networks together are about half a megabyte. They run in a Web Worker, in TypeScript and a little WebAssembly, without a machine learning library. The [longer description](maker/app/how-it-works/page.tsx) also tells what went wrong on the way.

## Run and test it

The app is in [`maker/`](maker). It is a Next.js site that builds to plain files. You need Node 22 or newer.

```sh
cd maker
npm ci
npm run dev        # http://localhost:3160
npm test           # unit tests
npm run typecheck && npm run lint
npm run build      # the finished site, in maker/out
npm run e2e        # browser tests on the finished site, in Google Chrome
```

`NEXT_PUBLIC_SITE=https://your.address npm run build` builds it for another address. `maker/tools/photo` has the programs that make test photos, train the networks and count mistakes. They need the collections below, which are not in this repository: put them into `maker/.data/`, which git ignores.

## Limits

- On 194 test photos, 99.0 % of the characters were right before anybody corrected anything, and 98.4 % on 161 photos with deep shadows, folds, a flash, coloured paper or tablet notes. A computer made these photos from the pen strokes of 20 people. The networks never learned from them, but the app was tuned on other photos of the same people’s writing. Real photos can be easier or harder. [All results](maker/public/tests), with the misses, are public, and [this page](maker/app/accuracy/page.tsx) explains them.
- Small letters in thick marker still go wrong, and so does writing that a flash has bleached.
- Joined-up writing is hit and miss. The font keeps letters separate and does not join them again.
- It covers European languages in Latin script, Turkish and Vietnamese. Greek, Russian and other characters need the printed sheet. Scripts whose letters change when they meet, such as Arabic or Hindi, do not work.
- It needs a browser from the last few years: Chrome or Edge 112, Safari 16.4, Firefox 114, Samsung Internet 23, or newer.
- We have not tried every phone and program. Please [report](https://github.com/hmishra2250/handwrite-font-maker/issues) what does not work, and leave out photos that show anything private.

## Credits

The networks learned from people who shared their handwriting, and we test with it: [UJI Pen Characters](https://doi.org/10.24432/C5FG8S), [PluColl](https://zenodo.org/records/7894283), the [Greater Poland handwriting dataset](https://zenodo.org/records/23070551), the [CSAFE Handwriting Database](https://doi.org/10.25380/iastate.10062203), [GNHK](https://github.com/GoodNotes/GNHK-dataset) and [Ink and Identity](https://data.mendeley.com/datasets/2nm9cp89df). All are licensed under CC BY 4.0. We changed the data, for example by cutting out single letters. The [credits page](maker/app/about/page.tsx) names the authors and says what was used for what.

The typeface of the site is Alegreya Sans by Juan Pablo del Peral ([SIL Open Font License](maker/public/type/OFL.txt)).

## Licence

The code is under the [MIT licence](LICENSE). The test results in `maker/public/tests` are under CC BY 4.0. The fonts you make belong to you.

The example fonts, the example photo and the example pictures in `maker/public`, the letter shapes in `maker/public/styles.bin` and the made-up photos in `maker/tests` are made from UJI Pen Characters (CC BY 4.0, changed). The two pictures of scanned letters are from the CSAFE Handwriting Database (CC BY 4.0, cut). The trained networks (`reader.bin`, `reader2.bin`, `cutter.bin`) are under the MIT licence like the code. They learned from the collections named above, so please name those too. [Licences of the code we use](maker/public/third-party-licences.txt).

The folders outside `maker/` are an [earlier version](docs/ALPHA-HANDOFF.md) with a server and logins. The site does not use them, nobody maintains them, and the automatic checks do not cover them.
