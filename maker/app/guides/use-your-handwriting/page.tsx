import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { CARDS, LAYERS } from "@/lib/cards/options";

export const metadata = guideMeta("use-your-handwriting");
export default function Page() {
  return <Guide slug="use-your-handwriting" lead="Your handwriting can travel with you. Download a font to type more words, or save a transparent picture to keep a particular signature, greeting or label just as you made it."
    sources={[
      ["Canva font uploads", "https://www.canva.com/help/upload-fonts/"],
      ["Canva PDF imports", "https://www.canva.com/help/import-and-edit-pdfs-canva/"],
      ["Goodnotes custom fonts", "https://support.goodnotes.com/hc/en-us/articles/8590342351759-Install-custom-fonts-for-use-in-Goodnotes"],
      ["Goodnotes Elements", "https://support.goodnotes.com/hc/en-us/articles/7353727577359-Create-Use-and-Share-Elements"],
      ["Procreate fonts", "https://help.procreate.com/procreate/handbook/text/text-fonts"],
      ["Figma fonts", "https://help.figma.com/hc/en-us/articles/360039956894-Add-a-font-to-Figma"],
      ["Cricut text tools", "https://help.cricut.com/hc/en-us/articles/5280755261719-Design-Space-Working-with-Text"],
      ["Adobe Express custom fonts", "https://helpx.adobe.com/express/web/brands-libraries-projects/create-manage-brands/add-custom-fonts-brands.html"],
    ]}>
    <h2>Choose your file</h2>
    <dl>
      <dt>Font (.ttf)</dt><dd>Type new words and change their size or colour in an app that can use custom fonts. Download your current handwriting through <strong>Use in Canva</strong> below the paper, or the Download tab.</dd>
      <dt>Transparent words (.png)</dt><dd>Type on the paper, then open <strong>Use in Canva</strong> and choose <strong>Save transparent words PNG</strong>. This leaves your paper settings alone. The image has clear space around the ink and can sit over another background. Edit the words here and download again when you need a change.</dd>
      {CARDS && <><dt>Finished card (.png)</dt><dd>Save the card preview to keep the whole composition together. Add that image to a design or send it to someone.</dd></>}
      {LAYERS && <><dt>Separate card artwork (.pdf, experimental)</dt><dd>Cards can export artwork, visible cropped photos and words as separate images in a PDF. A destination may preserve those pieces during import. The words are pixels and cannot be typed over as font text. Check the imported result before sending or printing it. Use the finished PNG when you need the same appearance as the preview.</dd></>}
    </dl>
    <p>Downloads are prepared on your device. You choose whether to upload them somewhere else. These steps involve saving a file and importing it yourself. They do not connect your accounts or install a font automatically.</p>

    <h2 id="canva">Canva</h2>
    <p>On Canva Free, upload the transparent PNG through Uploads and place it on your design. For editable text, Canva Pro, Teams, Business, Education and Nonprofits support font uploads for eligible owners, administrators and brand designers. In Brand, open the Brand Kit and Fonts, then upload the TTF. See the <Link href="/guides/canva/">Canva guide</Link> for the complete steps. Check your account’s current permissions first.</p>

    <h2 id="goodnotes">Goodnotes</h2>
    <p>Goodnotes uses installed system fonts on Apple devices. Install the font on your <Link href="/guides/mac/">Mac</Link> or <Link href="/guides/iphone-and-ipad/">iPhone or iPad</Link>, reopen Goodnotes and select it for a text box. To reuse a fixed signature or note, import a transparent PNG and save it as an Element. Check availability in your version when using Windows, Android or the web.</p>

    <h2 id="procreate">Procreate</h2>
    <p>On iPad, save the TTF to Files. Add a text layer in Procreate, open Edit Style and use Import Font to select it. For a fixed line of handwriting, import the transparent PNG as an image layer. The <Link href="/guides/iphone-and-ipad/#procreate">iPad guide</Link> explains the font route.</p>

    <h2 id="figma">Figma</h2>
    <p>On Windows or Mac, install the TTF locally and restart Figma. When using Figma in a browser, also install Figma’s font installer. Select your font on a text layer. A collaborator needs access to the same font to edit it. If you cannot install fonts, Figma’s help also describes an upload under Account, Your uploaded fonts. We have not tried that one. The transparent PNG route works for fixed artwork. Custom local fonts have device restrictions, so check Figma’s help if you use Linux or ChromeOS.</p>

    <h2 id="cricut">Cricut Design Space</h2>
    <p>Install the font on your supported device, reopen Design Space and choose System in the font picker. Cut a small sample to check thin strokes and joins. This is an outline font, so a pen traces each letter’s boundary. The <Link href="/guides/cricut/">Cricut guide</Link> covers joining letters and cutting.</p>

    <h2 id="office">Word and PowerPoint</h2>
    <p>Install the TTF on Windows or Mac and reopen the desktop app, then select it in the font list. People editing your document also need the font. Send a PDF for a fixed reading copy, or place a transparent PNG for a signature. Browser and mobile editions have different font restrictions. The <Link href="/guides/word-and-google-docs/">Word guide</Link> explains installation and letter alternates.</p>

    <h2 id="adobe">Adobe Express</h2>
    <p>Custom font upload is available on eligible Premium, Teams and Enterprise plans. Upload the TTF through the font controls or brand font settings, then select it for text. Account administrators may restrict this. Use a transparent PNG as an image if your account cannot upload fonts.</p>

    <h2>Keep a copy for later</h2>
    <p>Choose <strong>Open saved fonts</strong> on the home page to use the same font again. To change devices, choose <strong>Save a backup</strong>, then <strong>Open a backup</strong> on the new device. Keep that .handwriting file private. It holds your font, a picture of the ink on your page (or of your printed sheet) and the text you typed. Use the TTF for other apps.{CARDS && " A card draft is cleared when you close it or reload. Save the finished image before leaving."}</p>
  </Guide>;
}
