/** The characters we ask for, in the order people know them. */
export const GROUPS = [
  { name: "Small letters", chars: "abcdefghijklmnopqrstuvwxyz" },
  { name: "Capitals", chars: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" },
  { name: "Numbers", chars: "0123456789" },
  { name: "Signs", chars: ".,!?'\"-():;&@#%+=/" },
] as const;
export const BASIC = GROUPS.map((g) => g.chars).join("");
/** Characters nobody is asked for, but that the grid shows once they have been written. */
export const isBasic = (ch: string) => BASIC.includes(ch);

const NAMES: Record<string, string> = {
  ".": "full stop", ",": "comma", "!": "exclamation mark", "?": "question mark", "'": "apostrophe", '"': "quotation mark", "-": "hyphen", "(": "opening bracket", ")": "closing bracket", ":": "colon", ";": "semicolon",
  "&": "“and” sign", "@": "at sign", "#": "hash sign", "%": "percent sign", "+": "plus sign", "=": "equals sign", "/": "slash",
};
/** What to call a character in a sentence: "the small letter q", "the number 4", "the question mark". */
export const called = (ch: string) => {
  if (NAMES[ch]) return `the ${NAMES[ch]}`;
  if (/\p{N}/u.test(ch)) return `the number ${ch}`;
  if (/\p{Lu}/u.test(ch)) return `the capital ${ch}`;
  return /\p{L}/u.test(ch) ? `the small letter ${ch}` : `the sign ${ch}`;
};
