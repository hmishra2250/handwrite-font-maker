import type { FontFormat, FontSpec } from "../types";
import { compileFont } from "./compile";
import { iphoneProfile } from "./iphone";
import { familyName } from "./names";
import { zip } from "./zip";

const FOLDERS: Record<FontFormat, string> = { ttf: "", otf: "For design programs/", woff: "For websites/", woff2: "For websites/" };

/** Gives all styles of a family the same line height in old Windows programs too, which take it from the tallest glyph. */
export function level(specs: FontSpec[]): FontSpec[] {
  let top = 0, bottom = 0;
  for (const s of specs) for (const g of s.glyphs) for (const ring of g.outline) for (const curve of ring) for (const [, y] of curve) (top = Math.max(top, y)), (bottom = Math.min(bottom, y));
  return specs.map((s) => ({ ...s, reach: [Math.ceil(top), Math.floor(bottom)] }));
}

/** A download with all styles of a family: the fonts to install on top, further formats in folders, and how to use them. */
export async function compileFamily(styles: FontSpec[], formats: FontFormat[]): Promise<Uint8Array<ArrayBuffer>> {
  const specs = level(styles), family = familyName(specs[0].family), files: { name: string; bytes: Uint8Array }[] = [];
  for (const format of formats) for (const spec of specs) files.push({ name: `${FOLDERS[format]}${family} ${spec.style}.${format}`, bytes: await compileFont(spec, format) });
  const installed = files.filter((f) => f.name.endsWith(".ttf")), profile = `${family} for iPhone and iPad.mobileconfig`;
  if (installed.length) files.push({ name: profile, bytes: iphoneProfile(installed.map((f) => f.bytes), family) });
  const BYTE_ORDER_MARK = "\ufeff";
  return zip([{ name: "How to install.txt", bytes: new TextEncoder().encode(BYTE_ORDER_MARK + howTo(family, installed.map((f) => f.name), profile, formats).replaceAll("\n", "\r\n")) }, ...files]);
}

/**
 * Menu names as of December 2026. Those of Windows, Word, Mac and iPhone are from Microsoft's and Apple's help pages.
 * Canva's and Cricut's pages could not be opened, so theirs are from search results: look at these again.
 */
function howTo(family: string, fonts: string[], profile: string, formats: FontFormat[]): string {
  const file = fonts.length > 1 ? "font files (they end in .ttf)" : `font file (${fonts[0]})`, them = fonts.length > 1 ? "them" : "it";
  return `HOW TO USE "${family}"

This is a real font, made from your own handwriting. Once it is installed,
it is in the font list of the programs on that computer, phone or tablet.


WINDOWS
1. Right-click the downloaded .zip file and choose "Extract All".
2. Select the ${file}, right-click ${them} and choose "Install".

MAC
1. Double-click the downloaded .zip file to open it.
2. Double-click the ${file}, then click "Install".

IPHONE AND IPAD
1. Send "${profile}"
   to the iPhone or iPad, for example by email, and open it there.
2. Open Settings, tap "Profile Downloaded" near the top, then "Install".
   Do this within 8 minutes, or the phone forgets the file and you have to
   open it again. The phone says that the profile is not signed. That is
   expected: it holds your font and nothing else.
3. The font is now in apps where you can choose fonts, such as Pages.
To remove it: Settings > General > VPN & Device Management.

WORD
Install the font first, then start Word again. To make repeated letters
look different each time, like real handwriting:
1. Select your text and press Ctrl+D (Command+D on a Mac).
2. Open "Advanced" and tick "Use Contextual Alternates".
3. Tick "Kerning for fonts" too and enter 8, for more even gaps.

CANVA
Canva has its own list of fonts. Open your Brand Kit, go to "Fonts" and
choose "Upload a font". Pick the ${file}, not the .zip.
Your plan needs to include a Brand Kit, as Canva Pro does.

CRICUT DESIGN SPACE
Install the font first, then close Design Space and open it again. Add
some text and look for the font under "System".
${formats.includes("otf") ? `
FOR DESIGN PROGRAMS
That folder has the same font as .otf, which some design programs like
better. Install one kind or the other, not both.
` : ""}${formats.some((f) => f.startsWith("woff")) ? `
FOR WEBSITES
That folder has the font for use on web pages. It cannot be installed.
` : ""}`;
}
