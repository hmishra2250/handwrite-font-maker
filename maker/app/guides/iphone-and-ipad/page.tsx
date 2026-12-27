import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("iphone-and-ipad");
export default function Page() {
  return (
    <Guide slug="iphone-and-ipad" lead="You can install the font from the browser, without another app. It is then in apps that let you choose a font, such as Pages, Keynote and Goodnotes."
      sources={[
        ["Apple: Install a configuration profile", "https://support.apple.com/en-us/102400"],
        ["Apple: Stolen Device Protection", "https://support.apple.com/en-us/120340"],
        ["Apple: Change the look of text in Pages on iPhone", "https://support.apple.com/guide/pages-iphone/change-the-look-of-text-tana29e86157/ios"],
        ["Goodnotes: Install custom fonts", "https://support.goodnotes.com/hc/en-us/articles/8590342351759-Install-custom-fonts-for-use-in-Goodnotes"],
        ["Procreate: Importing your fonts", "https://help.procreate.com/articles/dxxlre-importing-your-fonts"],
      ]}
    >
      <h2>Install the font</h2>
      <ol>
        <li>On the iPhone or iPad, open your font under <Link href="/make/">Make a font</Link> in Safari. Go to Download and press <strong>Install on this iPhone or iPad</strong>. If Safari asks, choose Allow.</li>
        <li>Open the Settings app within eight minutes and tap <strong>Profile Downloaded</strong> near the top. After eight minutes the device deletes the file and you have to start again.</li>
        <li>Tap <strong>Install</strong> in the upper right corner and follow the instructions. The device says that the profile is not signed. That is expected: it was made on your device, and it holds your font and nothing else.</li>
        <li>Close the app you want to write in and open it again. Your font is in its font list.</li>
      </ol>
      <p>If Stolen Device Protection is on, an iPhone installs profiles only in familiar places such as your home. Anywhere else, Apple asks you to turn it off first, under Settings, Face ID & Passcode, and that takes an hour. Turn it on again afterwards.</p>
      <p>If you made the font on a computer, choose <strong>For iPhone and iPad</strong> under Download there. Send yourself the file by email, open it on the iPhone or iPad, and go on with step 2.</p>

      <h2>Apps that use it</h2>
      <dl>
        <dt>Pages and Keynote</dt>
        <dd>Select the text, tap the Format button, then Font. The information button beside the name of the font has light and bold.</dd>
        <dt>Goodnotes</dt>
        <dd>On iPhone and iPad it uses the fonts that are installed on the device. Install yours as above and choose it for typed text.</dd>
        <dt>Procreate</dt>
        <dd>It opens the font file itself, so you do not need to install anything. See the steps below.</dd>
        <dt>Canva and Cricut Design Space</dt>
        <dd>They have guides of their own: <Link href="/guides/canva/">Canva</Link> and <Link href="/guides/cricut/">Cricut</Link>.</dd>
        <dt>Word</dt>
        <dd>It depends. Answers on Microsoft’s own forum contradict each other on whether Word for iPhone and iPad takes other fonts. If yours works, it is in the font list under iOS Fonts after you have closed and reopened Word.</dd>
      </dl>

      <h2 id="procreate">Open it in Procreate</h2>
      <ol>
        <li>Under Download, choose <strong>Font file (.ttf)</strong>. It is saved in the Files app.</li>
        <li>In Procreate, open an artwork and tap Actions, then Add, then Add text.</li>
        <li>Tap the style button at the top right of the keyboard, then <strong>Import</strong>.</li>
        <li>Choose the font file. From now on it is in the font list of Procreate.</li>
      </ol>

      <h2>Where it does not work</h2>
      <p>Apple’s Notes app has styles for text but no choice of fonts, and the font of the system itself cannot be changed. For such places, type your text on the paper in this app and choose <strong>Save as picture</strong>. You can send or insert the picture anywhere.</p>

      <h2>Replace or remove the font</h2>
      <p>If you install a new version with the same name, it takes the place of the old one. To remove the font, open Settings, then General, then VPN & Device Management. Tap the profile with the name of your font and remove it.</p>
    </Guide>
  );
}
