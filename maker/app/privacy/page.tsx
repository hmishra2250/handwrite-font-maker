import { CARDS, PHOTO, REMEMBER } from "@/lib/cards/options";
import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { day, PRIVACY } from "@/lib/guides";
import { CODE, MAKER, pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "/privacy/", "Is it safe? Your handwriting stays on your device",
  "No account, no upload, no cookies and no visitor counting. What your browser keeps, how to delete it, and what the company that hosts the website sees.",
);
export default function Page() {
  return (
    <TextPage title="Privacy" lead="Your handwriting stays on your device. There is no account, no upload, no cookie and no visitor counting.">
      <h2 id="check">Check it yourself</h2>
      <p>You don’t have to believe us. The app makes your font without the internet:</p>
      <ol>
        <li>Open <Link href="/make/">Make a font</Link> and wait a few seconds.</li>
        <li>Switch off Wi-Fi and mobile data.</li>
        <li>Choose your photo, and download the font.</li>
      </ol>
      <p>We did this on 26 December 2026 in Chromium, the browser that Chrome is built on. The photo was read and the font was saved while the connection was cut. The <a href={CODE}>source code</a> is open as well.</p>

      <h2>Is it risky to share your handwriting?</h2>
      <p>With this app you share it with nobody, unless you pass on the font. Whoever has the font file can write in your hand, so give it to people you trust. Leave your signature out of it.</p>

      <h2>What your browser keeps</h2>
      <p>Your browser reads the photo, makes the font and saves your work in its own storage on your device. For each font it keeps:</p>
      <ul>
        <li>the name of the font, and your own name if you typed it</li>
        <li>the outlines of your letters and your settings</li>
        <li>the text you typed on the paper</li>
        <li>a picture of the ink on your page, or of your printed sheet, so that you can compare letters with it. The photo itself is not kept.</li>
      </ul>
      <p>If you use a page you have already written, the browser remembers what you type about it until the page is read or you close the tab.</p>
      <p>If you install the font on an iPhone or iPad, the browser also keeps a copy of the installation file until you delete a font.</p>
      <p>None of this is sent to us or to anybody else. People who use the same browser on the same device can open your fonts.</p>

      {CARDS && <>
        <h2>What happens to a card?</h2>
        <p>Your card message{PHOTO ? " and any pictures you choose stay" : " stays"} in memory while you edit. Closing the card or reloading the page clears the draft. Switching designs keeps unused photos in the editor. Only the visible crops appear in your saved card. Downloads stay where you put them. If you share it, the app you choose receives the image. Your font file stays here.</p>
        {REMEMBER && <p>After you save or share a card, this browser remembers which design you used for that font. Deleting the font removes that preference.</p>}
      </>}
      <p>If you upload a download to another service, that service receives the file you choose. A font lets other people type in your handwriting. Share it only with people you trust.</p>
      <h2>How long it stays</h2>
      <p>Your fonts stay until you delete them, with a few exceptions. Safari may clear them if you use it for seven days without coming back to this website. Fonts also belong to this web address: under another address the list is empty. Any browser may clear them when the device runs out of space, and private windows forget everything when you close them.</p>
      <p>Choose <strong>Save a backup</strong> before switching browsers or clearing site data. Keep the .handwriting file private. It contains your font, a picture of the ink on your page (or of your printed sheet) and the text you typed. To restore it, choose <strong>Open saved fonts</strong> and then <strong>Open a backup</strong>.</p>

      <h2>How to delete it</h2>
      <ol>
        <li>Open <Link href="/make/">Make a font</Link>. Your fonts are listed under “Saved fonts”.</li>
        <li>Press <strong>Delete</strong> next to a font. You can bring it back until you close or reload the page. After that it is gone.</li>
      </ol>
      <p>To remove everything at once, delete the data of this website in the settings of your browser.</p>
      <p>Files you downloaded and fonts you installed stay where they are. The guides say how to remove a font from <Link href="/guides/windows/">Windows</Link>, a <Link href="/guides/mac/">Mac</Link>, or an <Link href="/guides/iphone-and-ipad/">iPhone or iPad</Link>.</p>

      <h2>What the hosting company sees</h2>
      <p>The website itself comes from the servers of Vercel, a hosting company. As with any website, your browser has to ask for the pages. With each request Vercel receives your IP address, the address of the page, the time, and the name of your browser. From the IP address it works out your country and city. Vercel describes this in its <a href="https://vercel.com/legal/privacy-notice">privacy notice</a>.</p>
      <p>{MAKER.name} in India runs this website alone and can see recent requests in Vercel’s log for a short time. They are only there to find faults and misuse. Your handwriting is never part of a request.</p>
      <p>For a private question, or if your handwriting is shown here and you want it removed, write through <a href={MAKER.url}>{MAKER.url.replace(/^https:\/\/(www\.)?|\/$/g, "")}</a>.</p>

      <h2>GitHub</h2>
      <p>The source code and the list of known problems are on GitHub. If you report a problem there, your report is public. Leave out photos that show anything private.</p>

      <p className="text-soft">Last changed on {day(PRIVACY)}.</p>
    </TextPage>
  );
}
