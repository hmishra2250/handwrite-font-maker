import { CARDS } from "./cards/options";

/** The day the facts in the guides and in the comparison were last checked against the official pages. */
export const CHECKED = "2026-12-24";
/** The day the text about privacy last changed. */
export const PRIVACY = "2027-01-02";
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The guides, in the order people need them: make the font, install it, use it. `name` is short, for lists beside the
 * text. `title` is the heading. `says` is the sentence below it in the list of guides, and what search engines show.
 */
export const GUIDES = [
  { slug: "good-photo", name: "A good photo", title: "Take a good photo of your handwriting", says: "Which pen and paper to use, how to hold the phone, and what to do if the photo cannot be read." },
  { slug: "letters-that-look-written", name: "Letters that look written", title: "Why a handwriting font looks fake, and what helps", says: "Letters that repeat exactly, gaps that are all the same, lines that are too straight: what gives a handwriting font away, and how to fix each one." },
  { slug: "windows", name: "Windows", title: "Install your handwriting font on Windows", says: "Install the font file in Windows 11 or 10, find it in your programs, replace it or remove it." },
  { slug: "mac", name: "Mac", title: "Install your handwriting font on a Mac", says: "Add the font with Font Book, so that Pages, Word and other programs can use it, and remove it again." },
  { slug: "iphone-and-ipad", name: "iPhone and iPad", title: "Use your handwriting font on an iPhone or iPad", says: "Install it from the browser for Pages, Keynote and Goodnotes, or open the font file in Procreate." },
  { slug: "android", name: "Android", title: "Use your handwriting font on Android", says: "Android has no place for your own fonts, but some apps open the font file themselves. Here is which ones do." },
  { slug: "word-and-google-docs", name: "Word and Google Docs", title: "Use your handwriting font in Word and Google Docs", says: "Two settings that make text in Word look written, how to share the file, and a way around for Google Docs." },
  { slug: "canva", checked: "2027-01-02", name: "Canva", title: "Use your handwriting font in Canva", says: "Which Canva plans let you upload a font, where to upload it, and what works on the free plan." },
  { slug: "use-your-handwriting", checked: "2027-01-02", name: "Use it in other apps", title: "Take your handwriting into other apps", says: `Choose a font${CARDS ? ", transparent words or a finished card" : " or transparent words"} for Canva, Goodnotes, Procreate, Figma, Cricut, Word, PowerPoint and Adobe Express.` },
  { slug: "cricut", name: "Cricut", title: "Use your handwriting font in Cricut Design Space", says: "Cut your handwriting as one piece, and why a pen draws around the letters instead of writing them." },
] as const;
export type Slug = (typeof GUIDES)[number]["slug"];
/** The day one guide was checked. One that is newer than the others, or was read again, has a day of its own. */
export const checkedDay = (g: (typeof GUIDES)[number]) => ("checked" in g ? g.checked : CHECKED);
