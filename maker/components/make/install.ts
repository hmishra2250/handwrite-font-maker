export const SYSTEMS = { windows: "Windows", mac: "a Mac", iphone: "an iPhone or iPad", android: "Android", linux: "Linux", canva: "Canva", word: "Word", cricut: "Cricut Design Space", google: "Google Docs" } as const;
export type System = keyof typeof SYSTEMS;
/** How a font gets onto an iPhone or iPad: straight from this page, as a file on the device itself, or from another device. */
export type Way = "straight" | "file" | "away";

const REOPEN = "Close and reopen the programs that were open. Your font is in their list.";
const STEPS: Record<Exclude<System, "iphone">, string[]> = {
  windows: ["Open your downloads and double-click the font file.", "Press Install.", REOPEN],
  mac: ["Open your downloads and double-click the font file.", "Press Install in the window that opens.", REOPEN],
  linux: ["Open your downloads and double-click the font file.", "Press Install.", REOPEN],
  android: [
    "Android cannot add a font for all apps, but some apps open font files themselves: Phonto and PixelLab for text on pictures, and Canva with a paid, Education or Nonprofits plan.",
    "Open the list of fonts in the app, look for My fonts or Import, and choose the file from your downloads.", "For all other apps, type your words here on the paper and save them as a picture.",
  ],
  canva: ["In Canva, open Brand, your Brand Kit, then Fonts. This needs a paid plan, or Canva for Education or Nonprofits.", "Choose Add to category, then Upload a font, and pick the file. You may use it: it is yours.", "Choose your font from the list in any design."],
  word: [
    "Install the font on Windows or a Mac first, then close and reopen Word.", "Choose your font on the Home tab.",
    "To make repeated letters differ as in real writing, select the text, press Ctrl+D (Command+D on a Mac), open Advanced and tick Use Contextual Alternates.",
  ],
  cricut: ["Install the font on the computer, iPhone or iPad you use for Design Space, then close and reopen Design Space.", "Add some text, click the name of the font, show only system fonts and choose yours.", "If letters touch, select the text and press Weld, so that they are cut as one piece."],
  google: ["Google Docs does not accept your own fonts.", "Type the text here on the paper, save it as a picture, and put the picture into your document.", "Or write in Word or Pages with your font, and share that as a PDF."],
};
const IPHONE: Record<Way, string[]> = {
  straight: ["Tap the install button above and choose Allow."],
  file: ["Tap the install button above and save the file.", "Open the Files app, look under Downloads and tap the file."],
  away: ["Get the file for iPhone and iPad, further down under Other files.", "Send it to the device, for example with AirDrop or by email, and tap it there."],
};
export const stepsFor = (system: System, way: Way) => (system !== "iphone" ? STEPS[system] : [
  ...IPHONE[way], "Open Settings within eight minutes. Near the top it says Profile Downloaded: tap it, then Install.", "It will say that the profile is not signed. That is expected: it was made on your own device.",
  "Your font is now in Pages, Keynote, Goodnotes and other apps with a list of fonts.",
]);
/** The page of ours that tells more. */
export const guideFor = (system: System) => ({ iphone: "iphone-and-ipad", word: "word-and-google-docs", google: "word-and-google-docs", linux: "" } as Partial<Record<System, string>>)[system] ?? system;

export function systemHere(): System {
  const ua = navigator.userAgent;
  // iPads say they are Macs, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  // A Chromebook has no place for fonts of one's own either, and Google Docs is what people write with there.
  return /Android/.test(ua) ? "android" : /CrOS/.test(ua) ? "google" : /Mac/.test(ua) ? "mac" : /Linux|X11/.test(ua) ? "linux" : "windows";
}
/** Links in Instagram and the like open in a window of that app. Their names are the only sign: otherwise these windows call themselves Safari or Chrome. */
export const insideAnotherApp = () => /Instagram|Barcelona|FBA[NV]\/|FB_IAB|musical_ly|trill_|Bytedance|Snapchat|Pinterest\/|LinkedInApp|Twitter|\bLine\/|MicroMessenger/.test(navigator.userAgent);
/** Only Safari hands a profile on to the settings of the iPhone. The other browsers there name themselves after "Version" or leave it out. */
export const wayHere = (): Way => (systemHere() !== "iphone" ? "away" : /Version\/\S+ (Mobile\/\S+ )?Safari\//.test(navigator.userAgent) && !insideAnotherApp() ? "straight" : "file");
