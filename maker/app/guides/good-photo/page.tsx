import { Guide, guideMeta } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata = guideMeta("good-photo");
export default function Page() {
  return (
    <Guide slug="good-photo" lead="The sharper the photo, the smoother the letters. You need a dark pen, any paper and a phone.">
      <h2>Write the six lines</h2>
      <ol>
        <li>Open <Link href="/make/">Make a font</Link> to see the six lines, and copy them onto paper, one below the other. Plain, lined and squared paper all work.</li>
        <li>Use a dark pen. Pencil works too if it is not faint. With a thick marker, write larger, or the letters close up.</li>
        <li>Leave a line free between the rows, so that no tail of a g or j runs into the letters below it.</li>
        <li>Leave a little space between the letters of a word. Where letters touch, the app has to cut them apart, and that is where most mistakes happen.</li>
        <li>Write at your usual size and speed. The font will look like the page you give it.</li>
      </ol>
      <p>In a hurry? Copy only the first line. It has every small letter, and the app makes up the rest in your style.</p>

      <h2>Take the photo</h2>
      <ol>
        <li>Lay the paper flat in daylight or under a lamp. Shadows do little harm: the app removes them, together with the printed lines of the paper. Leave the flash off. It bleaches the letters it hits.</li>
        <li>Hold the phone straight above the page and go close, until the six lines fill the picture. Keep other writing out of view.</li>
        <li>Hold still, or rest your elbows on the table. Blur makes the letters bumpy.</li>
        <li>Press <strong>Take a photo</strong> on a phone or <strong>Choose a photo</strong> on a computer. There you can also drop the picture onto the page or paste it, or point your phone at the square code to go on with the phone.</li>
      </ol>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <figure>
          <div role="img" aria-label="A sheet of lined paper on a table. The six lines take up a small part of the picture." className="aspect-[4/3] rounded-sheet bg-[url(/example.jpg)] bg-cover bg-top" />
          <figcaption className="mt-1 text-small text-soft">This can be read, but the letters are small.</figcaption>
        </figure>
        <figure>
          <div role="img" aria-label="The same sheet from closer. The writing fills the width of the picture." className="aspect-[4/3] rounded-sheet bg-[url(/example.jpg)] bg-[length:185%] bg-[position:28%_4.5%]" />
          <figcaption className="mt-1 text-small text-soft">Better: the writing fills the width.</figcaption>
        </figure>
      </div>

      <h2>If you write on a tablet</h2>
      <p>Write the six lines in any notes app, save the page as a picture and choose it like a photo. Light writing on a dark page works too.</p>

      <h2>If the photo cannot be read</h2>
      <p>The app says what is wrong. This is what helps:</p>
      <dl>
        <dt>No writing found in this photo</dt>
        <dd>Go closer, add light, and keep everything out of the picture that is not part of the six lines.</dd>
        <dt>This does not look like the six lines</dt>
        <dd>If your page says something else, choose <strong>Use a page you have already written</strong> at the start, or type its text into the box and press Read it again. If it does show the six lines, press “These are the six lines, read it anyway”.</dd>
        <dt>This browser cannot open photos that end in .heic</dt>
        <dd>Take a screenshot of the photo and use that. Or open this site on the iPhone the photo comes from and choose it there.</dd>
        <dt>This picture is too small</dt>
        <dd>Use the original photo. Previews, and pictures that went through a chat app, are often much smaller.</dd>
        <dt>A corner of the sheet is out of view</dt>
        <dd>This is about the <Link href="/sheet/">printed sheet</Link>. All four round marks must be in the photo.</dd>
      </dl>

      <h2>Check the letters</h2>
      <p>The yellow box in the Letters tab shows the letters we are not sure of. If they all look right, one button says so. Tap one that looks wrong to compare it with your page: you can choose another one you wrote, rub out parts that do not belong to it, or write it again on the screen.</p>
      <p>A second photo helps as well. Press <strong>Add another photo</strong> at the end of the Letters tab, and its letters join the ones you have.</p>
      <p>If you join all your letters when you write, use the <Link href="/sheet/">printed sheet</Link> instead of the six lines. There, every letter has a box of its own.</p>
    </Guide>
  );
}
