/** Glyph names as Adobe's list has them, so that text copied out of a PDF comes back as the right letters. */
const ASCII = "space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at".split(" ");
const AFTER_Z = "bracketleft backslash bracketright asciicircum underscore grave".split(" "), AFTER_SMALL_Z = "braceleft bar braceright asciitilde".split(" ");

/** Marks by code point, with the word that Adobe adds to a letter's name for them. */
export const MARK_NAMES: Record<number, string> = {
  0x300: "grave", 0x301: "acute", 0x302: "circumflex", 0x303: "tilde", 0x304: "macron", 0x306: "breve", 0x307: "dotaccent", 0x308: "dieresis", 0x309: "hookabove",
  0x30a: "ring", 0x30b: "hungarumlaut", 0x30c: "caron", 0x31b: "horn", 0x323: "dotbelow", 0x326: "commaaccent", 0x327: "cedilla", 0x328: "ogonek",
};
const OTHERS: Record<string, string> = {
  "\u00a0": "nbspace", "¡": "exclamdown", "¢": "cent", "£": "sterling", "¤": "currency", "¥": "yen", "¦": "brokenbar", "§": "section", "¨": "dieresis", "©": "copyright", "ª": "ordfeminine", "«": "guillemotleft",
  "¬": "logicalnot", "®": "registered", "¯": "macron", "°": "degree", "±": "plusminus", "²": "twosuperior", "³": "threesuperior", "´": "acute", "µ": "mu", "¶": "paragraph", "·": "periodcentered", "¸": "cedilla",
  "¹": "onesuperior", "º": "ordmasculine", "»": "guillemotright", "¼": "onequarter", "½": "onehalf", "¾": "threequarters", "¿": "questiondown", "Æ": "AE", "æ": "ae", "Ð": "Eth", "ð": "eth", "×": "multiply",
  "Ø": "Oslash", "ø": "oslash", "Þ": "Thorn", "þ": "thorn", "ß": "germandbls", "÷": "divide", "Đ": "Dcroat", "đ": "dcroat", "Ħ": "Hbar", "ħ": "hbar", "ı": "dotlessi", "Ł": "Lslash", "ł": "lslash",
  "Ŋ": "Eng", "ŋ": "eng", "Œ": "OE", "œ": "oe", "Ŧ": "Tbar", "ŧ": "tbar", "ƒ": "florin", "ˆ": "circumflex", "ˇ": "caron", "˘": "breve", "˙": "dotaccent", "˚": "ring", "˛": "ogonek", "˜": "tilde", "˝": "hungarumlaut",
  "–": "endash", "—": "emdash", "‘": "quoteleft", "’": "quoteright", "‚": "quotesinglbase", "“": "quotedblleft", "”": "quotedblright", "„": "quotedblbase", "†": "dagger", "‡": "daggerdbl", "•": "bullet",
  "…": "ellipsis", "‰": "perthousand", "‹": "guilsinglleft", "›": "guilsinglright", "⁄": "fraction", "€": "Euro", "™": "trademark", "−": "minus", "≈": "approxequal", "≠": "notequal", "≤": "lessequal", "≥": "greaterequal",
};

export function glyphName(ch: string): string {
  const code = ch.codePointAt(0)!;
  if (/^[A-Za-z]$/.test(ch)) return ch;
  if (code >= 32 && code < 65) return ASCII[code - 32];
  if (code > 90 && code < 97) return AFTER_Z[code - 91];
  if (code > 122 && code < 127) return AFTER_SMALL_Z[code - 123];
  if (OTHERS[ch]) return OTHERS[ch];
  // The list has few names for letters with two marks, and means Ţ by Tcommaaccent. uniXXXX is always understood.
  const [base, mark, more] = [...ch.normalize("NFD")].map((c) => c.codePointAt(0)!);
  if (base < 128 && MARK_NAMES[mark] && !more && !"Țț".includes(ch)) return String.fromCodePoint(base) + MARK_NAMES[mark];
  return code > 0xffff ? `u${code.toString(16).toUpperCase()}` : `uni${code.toString(16).toUpperCase().padStart(4, "0")}`;
}
