import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { CARDS, LAYERS } from "@/lib/cards/options";

export const metadata = guideMeta("canva");
export default function Page() {
  return (
    <Guide slug="canva" lead="Canva takes your font if you have Canva Pro, Business, Teams, Education or Nonprofits. On the free plan you cannot upload fonts, but you can add your text as a picture."
      sources={[["Canva font uploads", "https://www.canva.com/help/upload-fonts/"], ["Canva PDF imports", "https://www.canva.com/help/import-and-edit-pdfs-canva/"]]}
    >
      <h2>Upload the font</h2>
      <ol>
        <li>Open your font under <Link href="/make/">Make a font</Link>, go to Download and press <strong>Download font</strong>. Canva takes this .ttf file. It does not take zip files.</li>
        <li>On the home page of Canva, choose <strong>Brand</strong>, then your Brand Kit, then Fonts.</li>
        <li>Choose Add to category, then <strong>Upload a font</strong>, and pick the file.</li>
        <li>Confirm that you may use the font. You may: it is your own handwriting.</li>
        <li>In a design, select a text and choose your font from the list.</li>
      </ol>
      <p>In the Canva app, tap More, then Brand, then Fonts, then Add, then Upload a font.</p>
      <p>In a team, only the owner, administrators and brand designers can upload fonts.</p>

      <h2>Bold and light</h2>
      <p>Canva wants every weight as a file of its own. Choose <strong>Light, regular and bold</strong> under Download, open the zip file, and upload the .ttf files you need.</p>

      <h2>If a repeated letter always looks the same</h2>
      <p>Your font takes turns between the letters you wrote twice, but Canva does not say whether it uses this part of a font. For a name or a short line, a picture shows your handwriting with all its variety.</p>

      <h2>Without a paid plan</h2>
      <ol>
        <li>Open your font in this app and type your text on the paper. Below it, open <strong>Use in Canva</strong>.</li>
        <li>Press <strong>Save transparent words PNG</strong>. Your paper settings stay the same.</li>
        <li>Upload the picture to your design like any other picture. Only the words are in it, so your background stays visible around them.</li>
      </ol>
      {CARDS && <h2>Bring a card into Canva</h2>}
      <p>{CARDS && "Save the finished card as a PNG and upload it to keep its appearance. "}{LAYERS && "Cards also offer an experimental PDF with separate artwork, visible photos and handwriting images. Canva may preserve these pieces when importing the PDF. The handwriting remains pixels. Check the imported result before sharing. "}The <Link href="/guides/use-your-handwriting/">file guide</Link> explains the choices.</p>
    </Guide>
  );
}
