import { Guide, guideMeta, Written } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("cricut");
export default function Page() {
  return (
    <Guide slug="cricut" lead="Design Space uses the fonts on your computer, iPhone or iPad at no charge, so you can cut your own handwriting. A pen, though, draws around the letters instead of writing them."
      sources={[
        ["Cricut: Using fonts in Design Space", "https://help.cricut.com/hc/en-us/articles/360009424514"],
        ["Cricut: Working with text", "https://help.cricut.com/hc/en-us/articles/5280755261719-Design-Space-Working-with-Text"],
        ["Cricut: Combine, Slice and Weld", "https://help.cricut.com/hc/en-us/articles/9503908902551-Using-Combine-Slice-and-Weld-to-create-new-shapes-in-Design-Space"],
        ["Cricut: Writing in Design Space", "https://cricut.com/blog/gb/how-to-use-writing-in-cricut-design-space"],
        ["Cricut: Which fonts cut well", "https://cricut.com/blog/working-with-fonts-in-the-cricut-design-space"],
        ["Cricut: Joy 2 Quick Start Guide", "https://help.cricut.com/hc/en-us/articles/36545520180887-Cricut-Joy-2-Quick-Start-Guide"],
      ]}
    >
      <h2>Cut your handwriting</h2>
      <ol>
        <li>Install the font on the device you use for Design Space: <Link href="/guides/windows/">Windows</Link>, <Link href="/guides/mac/">Mac</Link>, or <Link href="/guides/iphone-and-ipad/">iPhone and iPad</Link>.</li>
        <li>Close Design Space and open it again. It reads the installed fonts each time you sign in.</li>
        <li>Add your text. Click the name of the font in the toolbar, show only system fonts, and choose yours.</li>
        <li>Set the size, then change <strong>Letter Space</strong> until the letters of a word touch, or until they stand clearly apart.</li>
        <li>If letters touch, select the text and press <strong>Weld</strong> in the Layers panel, so that they are cut as one piece.</li>
      </ol>
      <p>Welded text cannot be edited any more. <strong>Unite</strong>, under Combine, gives the same cut and leaves the text as it is.</p>

      <h2>Make a font that cuts well</h2>
      <p>Cricut says that the best fonts for cutting have smooth edges and lines of an even thickness.</p>
      <ul>
        <li>For smooth edges, take a <Link href="/guides/good-photo/">sharp photo</Link>.</li>
        <li>For an even thickness, open Adjust before you download the font and move <strong>Neatness</strong> towards Very neat. The letters then all get about the same thickness.</li>
        <li>Choose a size at which the loops of letters such as a and e are not tiny. For its Joy 2, Cricut says that details inside a shape may not cut cleanly if they are smaller than 5 mm.</li>
      </ul>

      <h2>Draw with a pen</h2>
      <Written hand={2} says="What a pen draws: both sides of every stroke." style={{ color: "transparent", WebkitTextStroke: "1.25px var(--color-ink)" }}>Thank you</Written>
      <p>A font holds the outline of each stroke, not the path of the pen. A machine that draws follows the outline, so the letters come out hollow. Cricut’s own writing fonts are different: they are made of single lines. This app cannot make a font of single lines.</p>
      <p>There is a way around for small text. Choose the light weight and a small size. When a stroke is no wider than the line of the pen, both sides run together and look like one.</p>
    </Guide>
  );
}
