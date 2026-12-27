import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("windows");
export default function Page() {
  return (
    <Guide slug="windows" lead="After this, your font is in the font list of Word and most other programs on the computer."
      sources={[
        ["Microsoft: Install custom fonts for Office", "https://support.microsoft.com/en-us/office/fonts/download-and-install-custom-fonts-to-use-with-office"],
        ["Microsoft: Add a font", "https://support.microsoft.com/en-us/word/add-a-font"],
        ["Microsoft: Manage fonts in Windows", "https://support.microsoft.com/en-us/windows/experience/personalization/manage-fonts-in-windows"],
      ]}
    >
      <h2>Install the font</h2>
      <ol>
        <li>Open your font under <Link href="/make/">Make a font</Link>, go to Download and press <strong>Download font</strong>. The file ends in .ttf.</li>
        <li>Open your Downloads folder and double-click the file. Windows shows a preview of the font.</li>
        <li>Press <strong>Install</strong> at the top. If Windows asks whether to allow changes, choose Yes.</li>
        <li>Close Word and any other program that was open, and start it again. Your font is in the list under the name you gave it.</li>
      </ol>
      <p>This works in Windows 11 and Windows 10. To install the font for everybody who uses the computer, right-click the file and choose <strong>Install for all users</strong>.</p>

      <h2>Light and bold</h2>
      <p>Under Download, <strong>Light, regular and bold</strong> gives you a zip file with all three weights. Right-click it and choose Extract All. Then select the three .ttf files, right-click them and choose Install.</p>
      <p>The folder “For design programs” has the same three weights as .otf files. Install one kind, not both.</p>

      <h2>If a program does not list the font</h2>
      <ul>
        <li>Start the program again. Word, for example, finds new fonts only when it starts.</li>
        <li>Open Settings, then Personalization, then Fonts. If your font is there, it is installed, and the program does not take other fonts. Microsoft says that not all apps support them.</li>
        <li>Google Docs and Canva have font lists of their own. See the guides for <Link href="/guides/word-and-google-docs/#google-docs">Google Docs</Link> and <Link href="/guides/canva/">Canva</Link>.</li>
      </ul>

      <h2>Replace or remove the font</h2>
      <p>Open Settings, then Personalization, then Fonts. Choose the options of your font and press <strong>Uninstall</strong>. Do this before you install a newer version of the same font, or give the new version another name.</p>
    </Guide>
  );
}
