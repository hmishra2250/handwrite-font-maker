import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("android");
export default function Page() {
  return (
    <Guide slug="android" lead="Android has no place where you can add your own font for all apps. Some apps open font files themselves, and there your handwriting works."
      sources={[
        ["Phonto: Install fonts on Android", "https://phon.to/android/install_fonts"],
        ["Adobe: Add custom fonts in Adobe Express", "https://helpx.adobe.com/express/mobile/add-and-customize-text/add-custom-fonts.html"],
        ["Microsoft’s forum: Fonts in Word for Android", "https://learn.microsoft.com/en-us/answers/questions/5646681/how-to-download-install-new-urdu-fonts-in-word"],
        ["Samsung: Change the font on a Galaxy phone", "https://www.samsung.com/us/support/answer/ANS10001360/"],
      ]}
    >
      <h2>Get the font file</h2>
      <p>Open your font under <Link href="/make/">Make a font</Link>, go to Download and press <strong>Download font</strong>. The file ends in .ttf and is in your downloads.</p>

      <h2>Apps that open it</h2>
      <dl>
        <dt>Phonto, for text on photos</dt>
        <dd>In the Files app, hold your finger on the font file and share it with Phonto. Tap Install. The font is then under My Fonts.</dd>
        <dt>PixelLab, for text and logos</dt>
        <dd>Its page in the Play Store says that you can use your own fonts. Look for them in the font list of the app.</dd>
        <dt>Canva</dt>
        <dd>With a paid plan, or with Canva for Education or Nonprofits. See the <Link href="/guides/canva/">Canva guide</Link>.</dd>
        <dt>Adobe Express</dt>
        <dd>With a Premium, Teams or Enterprise plan. Tap Font, then Your fonts, then the upload button.</dd>
        <dt>Picsart</dt>
        <dd>As a paid feature. Open the fonts of the text tool, then My Fonts, then Add Fonts. The place can differ between versions.</dd>
      </dl>

      <h2>Apps that do not</h2>
      <ul>
        <li>Word, Excel and PowerPoint. A moderator of Microsoft’s forum says that Office apps for phones and tablets do not take custom fonts, and that this is by design.</li>
        <li>Google Docs, which offers only Google’s own fonts.</li>
        <li>Goodnotes for Android, Notewise and Samsung Notes. We found no way to add a font to any of them.</li>
        <li>The phone itself. On a Samsung phone, for example, the font setting only offers fonts from the Galaxy Store.</li>
      </ul>

      <h2>A picture works everywhere</h2>
      <p>Type your text on the paper in this app and choose <strong>Save as picture</strong>. You get a picture of the text in your handwriting, which you can send in a message or insert into a note.</p>
    </Guide>
  );
}
