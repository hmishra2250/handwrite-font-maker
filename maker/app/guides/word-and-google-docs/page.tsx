import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("word-and-google-docs");
export default function Page() {
  return (
    <Guide slug="word-and-google-docs" lead="Word on a computer uses your font as soon as it is installed, and two settings make the text look written. Google Docs takes no fonts, so there you add your text as a picture."
      sources={[
        ["Microsoft: Advanced font settings in Word", "https://support.microsoft.com/en-us/word/font-advanced-settings"],
        ["Microsoft: Embed fonts in a document", "https://support.microsoft.com/en-us/office/fonts/benefits-of-embedding-custom-fonts"],
        ["Google: Change how paragraphs and fonts look", "https://support.google.com/docs/answer/1663349?hl=en&co=GENIE.Platform%3DDesktop"],
        ["Google: Insert images", "https://support.google.com/docs/answer/97447?hl=en&co=GENIE.Platform%3DDesktop"],
      ]}
    >
      <h2>Use the font in Word</h2>
      <ol>
        <li>Install the font on <Link href="/guides/windows/">Windows</Link> or on your <Link href="/guides/mac/">Mac</Link>.</li>
        <li>Close Word and start it again.</li>
        <li>On the Home tab, choose your font by its name.</li>
      </ol>

      <h2 id="look-written">Make the text look written</h2>
      <p>If you wrote your letters more than once, the font takes turns between them. Word does this only after you turn it on.</p>
      <ol>
        <li>Select your text.</li>
        <li>On Windows, press Ctrl+D. On a Mac, choose Format, then Font. Open the <strong>Advanced</strong> tab.</li>
        <li>Tick <strong>Use Contextual Alternates</strong>, so that your letters take turns.</li>
        <li>Tick <strong>Kerning for fonts</strong> and enter 8, so that every pair of letters gets its own distance. Word does not do this for text smaller than 8 points.</li>
        <li>Press OK.</li>
      </ol>

      <h2>Send the document to somebody</h2>
      <p>Others see your handwriting only if the font travels with the file. Without it, Word shows Times New Roman or another font.</p>
      <ul>
        <li>On Windows, open File, then Options, then Save, and tick <strong>Embed fonts in the file</strong>. Leave “Embed only the characters used in the document” off if they are going to edit the text.</li>
        <li>In Word for Microsoft 365 on a Mac, the same setting is under Word, Preferences, Save.</li>
        <li>If nobody has to edit the text, send a PDF.</li>
      </ul>

      <h2>Word on a phone, a tablet or the web</h2>
      <p>Word for Android and Word in the browser cannot add your font. For the iPhone and iPad it depends, as the <Link href="/guides/iphone-and-ipad/">guide for those</Link> explains.</p>

      <h2 id="google-docs">Google Docs</h2>
      <p>The font list of Google Docs has only Google’s own fonts, and there is no way to add another one. A picture of your text works:</p>
      <ol>
        <li>Open your font in this app and type the text on the paper. Choose the colour of the ink, and <strong>No paper</strong> if only the words should show.</li>
        <li>Press <strong>Save as picture</strong>.</li>
        <li>In Google Docs, choose Insert, then Image, then <strong>Upload from computer</strong>.</li>
      </ol>
      <p>For a longer text, write it in Word or Pages with your font and share it as a PDF.</p>
    </Guide>
  );
}
