import { NAME } from "./site";

/** What ten free tools made of the same twelve people's writing. Counted from public/tests/other-tools-2026-12-27.csv; tests/others.test.ts counts it again. */
/** Right characters, all characters, fonts without a mistake, pictures, pictures without a font. */
export type Count = [right: number, of: number, perfect: number, pictures: number, none: number];
export type Tool = [name: string, url: string, counts: Count[]];
export const OTHERS_DAY = "27 December 2026";
export const PLAIN: Tool[] = [
  [NAME, "", [[912, 912, 12, 12, 0], [907, 912, 11, 12, 0], [910, 912, 11, 12, 0]]],
  ["InkToType", "https://inktotype.com/font-from-image/", [[912, 912, 12, 12, 0], [470, 912, 5, 12, 5], [80, 912, 1, 12, 9]]],
  ["HandToFont", "https://www.handtofont.com/", [[785, 912, 0, 12, 0], [516, 912, 0, 12, 0], [182, 912, 0, 12, 0]]],
  ["SPOE", "https://spoe.ai/handwriting-to-font", [[462, 912, 0, 12, 0], [0, 912, 0, 12, 1], [3, 912, 0, 12, 3]]],
];
export const SHEETS: Tool[] = [
  [NAME, "", [[456, 456, 6, 6, 0], [912, 912, 12, 12, 0]]],
  ["Handwriting Font Maker", "https://handwritingfontmaker.com/", [[456, 456, 6, 6, 0], [912, 912, 12, 12, 0]]],
  ["Hedgehox", "https://hedgehox.com/lab/handwriting-font-generator/", [[426, 426, 6, 6, 0], [852, 852, 12, 12, 0]]],
  ["inktype.cc", "https://inktype.cc/", [[438, 438, 6, 6, 0], [874, 876, 11, 12, 0]]],
  ["Slop Font", "https://slopographic.com/fontcreator/", [[372, 372, 6, 6, 0], [559, 744, 4, 12, 0]]],
  ["handwritingtofont.com", "https://handwritingtofont.com/font-template", [[443, 450, 2, 6, 0], [576, 900, 1, 12, 3]]],
  ["fonthead.dev", "https://fonthead.dev/handwriting", [[436, 438, 4, 6, 0], [146, 876, 2, 12, 9]]],
];
