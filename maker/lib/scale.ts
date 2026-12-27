import { LINES } from "./types";

/**
 * Font units per unit of measurement for one person, from how high their small letters and their capitals or tall
 * letters reach. Both have a say, so someone with tiny small letters does not end up with giant capitals.
 */
export const usualScale = (xHeight: number, tall: number) => Math.sqrt((LINES.xHeight / xHeight) * (LINES.cap / tall));

/** Lower case letters that sit between the baseline and the x-height, tall ones, and ones with a tail. */
export const SMALL = "acemnorsuvwxz", TALL = "bdfhkl", TAILED = "gjpqy";
