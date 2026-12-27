/** Blocks of characters by their bit in the OS/2 table, as listed in the OpenType specification. "-" is worked out apart. */
const BLOCKS = "0-7f 80-ff 100-17f 180-24f 250-2af,1d00-1d7f,1d80-1dbf 2b0-2ff,a700-a71f 300-36f,1dc0-1dff 370-3ff 2c80-2cff 400-4ff,500-52f,2de0-2dff,a640-a69f 530-58f 590-5ff a500-a63f 600-6ff,750-77f 7c0-7ff 900-97f 980-9ff a00-a7f a80-aff b00-b7f b80-bff c00-c7f c80-cff d00-d7f e00-e7f e80-eff 10a0-10ff,2d00-2d2f 1b00-1b7f 1100-11ff 1e00-1eff,2c60-2c7f,a720-a7ff 1f00-1fff 2000-206f,2e00-2e7f 2070-209f 20a0-20cf 20d0-20ff 2100-214f 2150-218f 2190-21ff,27f0-27ff,2900-297f,2b00-2bff 2200-22ff,2a00-2aff,27c0-27ef,2980-29ff 2300-23ff 2400-243f 2440-245f 2460-24ff 2500-257f 2580-259f 25a0-25ff 2600-26ff 2700-27bf 3000-303f 3040-309f 30a0-30ff,31f0-31ff 3100-312f,31a0-31bf 3130-318f a840-a87f 3200-32ff 3300-33ff ac00-d7af - 10900-1091f 4e00-9fff,2e80-2eff,2f00-2fdf,2ff0-2fff,3400-4dbf,20000-2a6df,3190-319f e000-f8ff 31c0-31ef,f900-faff,2f800-2fa1f fb00-fb4f fb50-fdff fe20-fe2f fe10-fe1f,fe30-fe4f fe50-fe6f fe70-feff ff00-ffef fff0-ffff f00-fff 700-74f 780-7bf d80-dff 1000-109f 1200-137f,1380-139f,2d80-2ddf 13a0-13ff 1400-167f 1680-169f 16a0-16ff 1780-17ff,19e0-19ff 1800-18af 2800-28ff a000-a48f,a490-a4cf 1700-171f,1720-173f,1740-175f,1760-177f 10300-1032f 10330-1034f 10400-1044f 1d000-1d0ff,1d100-1d1ff,1d200-1d24f 1d400-1d7ff f0000-ffffd,100000-10fffd fe00-fe0f,e0100-e01ef e0000-e007f 1900-194f 1950-197f 1980-19df 1a00-1a1f 2c00-2c5f 2d30-2d7f 4dc0-4dff a800-a82f 10000-1007f,10080-100ff,10100-1013f 10140-1018f 10380-1039f 103a0-103df 10450-1047f 10480-104af 10800-1083f 10a00-10a5f 1d300-1d35f 12000-123ff,12400-1247f 1d360-1d37f 1b80-1bbf 1c00-1c4f 1c50-1c7f a880-a8df a900-a92f a930-a95f aa00-aa5f 10190-101cf 101d0-101ff 102a0-102df,10280-1029f,10920-1093f 1f030-1f09f,1f000-1f02f"
  .split(" ").map((bit) => (bit === "-" ? [] : bit.split(",").map((r) => r.split("-").map((h) => parseInt(h, 16)))));
const BEYOND_16_BITS = 57;
/** A single letter that is a sign for a unit does not make a Greek font. */
const MICRO = 0x3bc;

/** Four 32-bit numbers saying which blocks the font has characters in. */
export function unicodeRanges(codes: number[]): number[] {
  const bits = [0, 0, 0, 0], set = (bit: number) => (bits[bit >> 5] |= 1 << (bit & 31));
  BLOCKS.forEach((ranges, bit) => codes.some((c) => c !== MICRO && ranges.some(([from, to]) => c >= from && c <= to)) && set(bit));
  if (codes.some((c) => c > 0xffff)) set(BEYOND_16_BITS);
  return bits;
}

/**
 * The old Windows character sets by bit, each with a few letters that set it apart. A set is claimed only when the font
 * has them all: Windows uses the font for that language on the strength of it.
 */
const SETS: [bit: number, letters: string][] = [
  [1, "ąćčęłńřśšžőű"], [2, "бджишщьюя"], [3, "αβγδλπσω"], [4, "ğışİöüç"], [5, "אבגשת"], [6, "ابجدر"], [7, "āčēģķļņšūž"], [8, "ăâđêôơư"], [16, "กขคงา"], [17, "あいアイ"], [18, "们这国"], [19, "가나다"], [20, "們這國"],
];
const LATIN = 0, MAC_ROMAN = 29;
/** Two 32-bit numbers of claimed character sets. Western is always one of them, or Windows would not list the font. */
export function codePages(codes: number[]): number[] {
  const has = new Set(codes);
  return [SETS.reduce((bits, [bit, letters]) => ([...letters].every((c) => has.has(c.codePointAt(0)!)) ? bits | (1 << bit) : bits), (1 << LATIN) | (1 << MAC_ROMAN)), 0];
}
