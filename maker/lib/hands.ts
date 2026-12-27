/**
 * The example hands of the website: people of the open UJI collection by writer number, see the about page. Their fonts
 * in public/hands are made by tools/hands.ts from the characters of the six lines and nothing else, as a visitor's would be.
 */
export const HANDS = [2, 8, 11, 35, 43, 52] as const;
/** Two more fonts that show one thing each. They hold only the characters of their text, so after a change here run the tool again. */
export const NEAT = { hand: 43, text: "What a lovely weekend" } as const;
export const ONE_LINE = { hand: 52, text: "Meet Anna at 7:30, Platform 4!" } as const;
