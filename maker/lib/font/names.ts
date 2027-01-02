import type { FontSpec } from "../types";

/** Windows keeps 31 characters of a family name. A longer one shows up cut off, or not at all in older programs. */
export const LONGEST_NAME = 31;
/** Letters that do not come apart into a plain letter and an accent. */
const PLAIN: Record<string, string> = { ß: "ss", æ: "ae", Æ: "AE", œ: "oe", Œ: "OE", ø: "o", Ø: "O", đ: "d", Đ: "D", ð: "d", Ð: "D", þ: "th", Þ: "Th", ł: "l", Ł: "L", ħ: "h", Ħ: "H", ı: "i", ŋ: "n", Ŋ: "N" };

/** Shortens a name, after a whole word if that leaves enough of it. */
function cut(text: string, most: number): string {
  let out = "";
  for (const ch of text) if ((out + ch).length > most) break; else out += ch;
  const word = out.lastIndexOf(" ");
  return (out.length < text.length && text[out.length] !== " " && word > most / 2 ? out.slice(0, word) : out).trim();
}

/**
 * The name as programs will show it: letters of any language, digits and simple punctuation. Emoji and signs that
 * programs trip over go, and so does a dot or @ in front, which macOS and Windows take as "hide this font".
 */
export function familyName(wanted: string): string {
  const kept = wanted.normalize("NFC").replace(/\p{Variation_Selector}/gu, "").replace(/[^\p{L}\p{M}\p{N}\u200c\u200d '’&+!().,_-]/gu, " ")
    // Many languages need marks and joiners behind a letter. Anywhere else they are the invisible rest of an emoji.
    .replace(/(\p{L}[\p{M}\u200c\u200d]*)|[\p{M}\u200c\u200d]/gu, "$1")
    .replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s+/g, " ").trim();
  return cut(kept, LONGEST_NAME) || "My Handwriting";
}

export type FontNames = {
  /** What Windows and Word list. Regular and Bold share it; a Light has one of its own. */
  family: string;
  style: "Regular" | "Bold";
  full: string;
  /** For printers and iPhones: plain letters only, and different for every font. */
  postScript: string;
  /** The family that newer programs group a Light under. */
  group?: { family: string; style: string };
};

export function fontNames({ family: wanted, style }: Pick<FontSpec, "family" | "style">): FontNames {
  const family = familyName(wanted), postScript = `${plain(family)}-${style}`;
  if (style !== "Light") return { family, style, full: style === "Bold" ? `${family} Bold` : family, postScript };
  const light = `${cut(family, LONGEST_NAME - 6)} Light`;
  return { family: light, style: "Regular", full: light, postScript, group: { family, style } };
}

/** A name that is not taken yet, also not by one that differs in spaces only, as Apple's devices take those for the same font; by adding a number that also survives the cut to the longest name. */
export function freeName(wanted: string, taken: string[]): string {
  // The names of a Light are cut shorter, to make room for that word.
  const most = LONGEST_NAME - 6, keys = (n: string) => [cut(familyName(n), most).toLowerCase(), plain(cut(familyName(n), most)).toLowerCase()], used = new Set(taken.flatMap(keys)), free = (n: string) => !keys(n).some((k) => used.has(k));
  if (free(wanted)) return wanted;
  for (let n = 2; ; n++) {
    const next = `${cut(familyName(wanted), most - 1 - String(n).length)} ${n}`;
    if (free(next)) return next;
  }
}

/** The name in plain letters and digits. When anything else than a space is lost on the way, a short code keeps two such names apart. */
function plain(family: string): string {
  const letters = [...family.normalize("NFKD").replace(/\p{M}/gu, "")].map((c) => PLAIN[c] ?? c).join("");
  const kept = letters.replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
  if (/^[A-Za-z0-9 ]*$/.test(family) && kept) return kept;
  let code = 7;
  for (const c of family) code = (Math.imul(code, 31) + c.codePointAt(0)!) >>> 0;
  return `${kept || "Handwriting"}${code.toString(36)}`;
}

/** Reads the PostScript name back from a font file. Phones tell fonts apart by it. */
export function postScriptName(font: Uint8Array): string {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength), u16 = (at: number) => view.getUint16(at), NAME = 0x6e616d65, POSTSCRIPT = 6;
  for (let t = 12; t < 12 + 16 * u16(4); t += 16) {
    if (view.getUint32(t) !== NAME) continue;
    const table = view.getUint32(t + 8);
    for (let r = table + 6; r < table + 6 + 12 * u16(table + 2); r += 12) {
      if (u16(r + 6) === POSTSCRIPT) return Array.from({ length: u16(r + 8) / 2 }, (_, i) => String.fromCharCode(u16(table + u16(table + 4) + u16(r + 10) + 2 * i))).join("");
    }
  }
  throw new Error("This is not a font file.");
}
