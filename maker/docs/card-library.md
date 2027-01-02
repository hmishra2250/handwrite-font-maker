# The card designs

24 designs in `lib/cards`. Each has an ID that never changes, because a saved font remembers the design used last. An entry has an example text, occasions, the number of photos and the artwork. Designs with a star come first in the list. Another colour or another example is not a new design.

| ID | Title | Photos | Art and occasion |
|---|---|---:|---|
| garden | Thank you ★ | 0 | Yellow cut-paper wildflowers, gratitude |
| cake | Birthday ★ | 0 | Pink iced cake, candles and cherries |
| jam | Strawberry jam ★ | 0 | Gingham, strawberry preserves, family gift |
| things | Little things ★ | 0 | Graph paper and illustrated daily objects for friends |
| fireworks | You did it ★ | 0 | A celebration framed by bursts of colour |
| letter | Love letter ★ | 0 | Scallops, stamp and envelope |
| note | Just because | 0 | Quiet cream stationery for a longer note or a seller thank-you |
| sunrise | Good luck | 0 | First-day mountain sunrise |
| lemons | Come over | 0 | Lemon boughs framing an invitation |
| recipe | Family recipe | 0 | Kitchen notebook with checkerboard trim |
| photo | Photo postcard ★ | 1 | Wide travel picture and dedicated caption |
| portrait | Birthday portrait ★ | 1 | Portrait arch, overlapping bright paper and confetti |
| instant | A moment together ★ | 1 | Taped instant print on a scrapbook page |
| bloom | In full bloom | 1 | Floral oval for a parent or a wedding |
| stamp | Air mail | 1 | Perforated stamp with postal stripes for a distant friend |
| night | Under the stars | 1 | Midnight sky around a romantic moon window |
| keepsake | Family keepsake | 1 | Archival print corners and a quiet dedication |
| sunbeam | Golden hour | 1 | Radial summer rays around a holiday memory |
| duo | Then and now ★ | 2 | Two matching portraits, anniversary or graduation |
| booth | Photo booth ★ | 3 | Vertical film strip with a note beside it |
| grid | Camera roll ★ | 4 | Colourful tiled memories framing a central note |
| film | Weekend reel | 3 | Wide cinematic strip, perforations and travel ticket |
| album | Our album | 5 | One hero and four small family snapshots |
| confetti | Year in colour | 6 | Two rows of three snapshots around a celebration |

## Rules

- A message has up to 280 characters and is never cut. If it does not fit, the editor says by how much.
- Every photo slot has to be filled. Photos can be up to 30 MB and 50 megapixels, and are reduced to 1440 pixels on the longer side. Photos that the chosen design does not show stay in memory until the editor is closed, and are never in a file that is saved.
- The picture that is saved is the preview, pixel for pixel. Printed cards, transparent words and the PDF with separate parts carry no "Made with" line.
- Drafts are not stored. Only the design used last is remembered for each font.
- Labels are 90 × 35 mm, two in a row and seven rows on A4 or Letter, centred, with shared lines to cut along.

After a change of designs, geometry or example art, run `node tools/card-examples.mjs`. It draws the examples for the home page and checks all 24 designs with six handwritings, in both sizes, with and without the credit line.

The [example pictures](../tools/card-example-art/NOTICE.md) are drawings, not photos of people.
