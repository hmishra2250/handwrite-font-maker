import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("mac");
export default function Page() {
  return (
    <Guide slug="mac" lead="After this, your font is in the font list of Pages, Word and most other programs on your Mac."
      sources={[
        ["Apple: Install and validate fonts in Font Book", "https://support.apple.com/guide/font-book/install-and-validate-fonts-fntbk1000/mac"],
        ["Apple: Remove, deactivate or activate fonts", "https://support.apple.com/guide/font-book/remove-deactivate-or-activate-fonts-fntb2bcb512d/mac"],
      ]}
    >
      <h2>Install the font</h2>
      <ol>
        <li>Open your font under <Link href="/make/">Make a font</Link>, go to Download and press <strong>Download font</strong>. The file ends in .ttf.</li>
        <li>Open your Downloads folder in the Finder and double-click the file.</li>
        <li>Click <strong>Install</strong> in the window that opens. The font is now in Font Book, the Mac’s own program for fonts.</li>
        <li>Quit Word and any other program that was open, and start it again. Your font is in the list under the name you gave it.</li>
      </ol>

      <h2>Light and bold</h2>
      <p>Under Download, <strong>Light, regular and bold</strong> gives you a zip file with all three weights. Double-click it to open it, start Font Book, and drag the three .ttf files into its window.</p>
      <p>The folder “For design programs” has the same three weights as .otf files. Install one kind, not both.</p>

      <h2>Install a newer version</h2>
      <p>Install it like the first one. Font Book notices that a font with this name is already there and asks what to do. Choose to replace the old one.</p>

      <h2>Remove the font</h2>
      <p>Open Font Book, select your font and press the Delete key. Confirm with <strong>Remove Fonts</strong>.</p>

      <h2>Your other devices</h2>
      <p>An iPhone or iPad needs its own installation, which <Link href="/guides/iphone-and-ipad/">takes a few taps</Link>. For text with letters that take turns in Word, <Link href="/guides/word-and-google-docs/#look-written">change two settings</Link> there.</p>
    </Guide>
  );
}
