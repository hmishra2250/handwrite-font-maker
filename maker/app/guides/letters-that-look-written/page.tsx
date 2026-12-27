import { Guide, guideMeta, Written } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("letters-that-look-written");
export default function Page() {
  return (
    <Guide slug="letters-that-look-written" lead="Three things give a handwriting font away: every e is the same e, every gap is the same width, and the line is too straight. All three can be fixed."
      sources={[
        ["Adobe: Apply OpenType features in Photoshop", "https://helpx.adobe.com/photoshop/desktop/text-typography/select-manage-fonts/apply-opentype-features.html"],
        ["Microsoft: Advanced font settings in Word", "https://support.microsoft.com/en-us/word/font-advanced-settings"],
      ]}
    >
      <h2>The same letter looks the same every time</h2>
      <p>Nobody writes a letter the same way twice, so write each one at least twice. The six lines have every small letter in them two times or more. When a letter soon comes back in your text, the font uses another one of your writings, up to four for each character.</p>
      <Written hand={2} says="Letters take turns.">better letters</Written>
      <Written hand={2} says="The same font without turns: every t and every e is the same." style={{ fontFeatureSettings: '"calt" 0' }}>better letters</Written>
      <p>There is a limit. With two writings of each letter, a word that you repeat again and again can look the same every second time. A letter you wrote only once never changes. More writings help with both.</p>
      <p>From a photo, the app uses a second writing only when it is sure that it read it correctly. To add more of them, open the Letters tab, choose a letter and press <strong>Write it on screen</strong>. On the <Link href="/sheet/">printed sheet</Link> every small letter has two boxes, so there the app does not have to guess.</p>
      <p>The program you type in decides whether letters take turns. Web browsers do it on their own. In Word you <Link href="/guides/word-and-google-docs/#look-written">turn it on for your text</Link>. In Photoshop, select the text, open the Character panel and its menu, and choose OpenType, then Contextual Alternates.</p>

      <h2>Joined-up writing</h2>
      <p>This app makes fonts with separate letters. It cuts joined-up writing apart where the letters meet, and you check the cuts afterwards. If you join most of your letters, write them one by one on the <Link href="/sheet/">printed sheet</Link>.</p>
      <p>If you want the letters to touch in the finished font, open Adjust and move <strong>Space between letters</strong> towards Tight. The joins will not all look like yours, because the font has no joined pairs of letters. For those, a tool with ligatures is the better choice. We <Link href="/calligraphr-alternative/">compare one here</Link>.</p>

      <h2>Accents and other languages</h2>
      <Written hand={11} says="This person never wrote ç, ê or ö. They are built from c, e and o.">garçon, fête, schön</Written>
      <p>Letters with accents are built from your own letters. This covers the European languages in Latin script, Turkish, Vietnamese and pinyin.</p>
      <p>To write them yourself, print the sheet called <strong>English and accents</strong>. <strong>My own characters</strong> makes a sheet for anything else, such as Greek, Russian or maths signs.</p>

      <h2>The gaps are all the same</h2>
      <Written hand={35} says="Every pair of letters has its own distance.">AVATAR P.T.</Written>
      <Written hand={35} says="The same font without that. The line is 8 % longer, and the gaps beside A, V and T are too wide." style={{ fontKerning: "none" }}>AVATAR P.T.</Written>
      <p>The app measures the gaps in your lines and gives every pair of letters its own distance, so that the o in To moves under the bar of the T. If one letter always stands too close, open it in the Letters tab and change <strong>Space before</strong> or <strong>Space after</strong> under Size and position.</p>

      <h2>The line is too straight</h2>
      <p><strong>Neatness</strong> under Adjust sets how far letters may wander from the line, and how much they differ in height and thickness. It starts in the middle. Move it towards As written for a note to a friend, and towards Very neat for labels or for cutting.</p>
    </Guide>
  );
}
