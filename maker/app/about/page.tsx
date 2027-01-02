import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { CODE, MAKER, NAME, pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "/about/", "About and credits",
  "Who makes this handwriting font tool, how it turns a photo into a font on your own device, and the open data, typeface and code it is built on.",
);

const CcBy = () => <>licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></>;

export default function Page() {
  return (
    <TextPage title="About this project" lead={`${NAME} turns a photo of your handwriting into a font. It is an independent open source project, free to use, with no accounts and no advertising.`}>
      <h2>Who makes it</h2>
      <p><a href={MAKER.url}>{MAKER.name}</a>, an AI engineer, made it and pays for it. There is nothing to buy here.</p>

      <h2>How it works</h2>
      <ol>
        <li>Your browser finds the paper in the photo and removes shadows and printed lines, until only your ink is left.</li>
        <li>It looks for the six lines in the ink. Two small neural networks read the letters together, and a third one cuts apart those that touch.</li>
        <li>It draws a smooth outline around every letter and measures the gaps between them.</li>
        <li>It makes up the letters you left out, builds accents from your own letters, and writes the font file.</li>
      </ol>
      <p>All of this happens on your device. The website only delivers the program. The page on <Link href="/privacy/">privacy</Link> says what your browser keeps, and how you can check it. There is a <Link href="/how-it-works/">longer description for developers</Link>, and all <Link href="/accuracy/">test results</Link> are public.</p>
      <p>Choosing between tools? Here is <Link href="/calligraphr-alternative/">how this one compares with Calligraphr</Link>.</p>

      <h2>Who owns the font</h2>
      <p>You do. The project claims no rights to the fonts made with it. Use yours for anything, also for things you sell. If it is somebody else’s handwriting, ask them or their family first. The letters you left out start from averages of an <Link href="#credits">open collection</Link>.</p>

      <h2>Source code and problems</h2>
      <p>The <a href={CODE}>source code</a> is on GitHub under the MIT licence. If something does not work, or a guide is out of date, <a href={`${CODE}/issues`}>report it there</a>. Reports are public, so leave out photos that show anything private.</p>

      <h2 id="credits">Credits</h2>
      <p>The app could not read handwriting without people who shared theirs. Thank you to them, and to everyone below.</p>
      <dl>
        <dt>UJI Pen Characters (Version 2)</dt>
        <dd>Handwriting of 60 people. Prat, F., Castro, M., Llorens, D., Marzal, A. and Vilar, J. (2008), UCI Machine Learning Repository, <a href="https://doi.org/10.24432/C5FG8S">doi.org/10.24432/C5FG8S</a>, <CcBy />. We made the example fonts and the example photo on this website from it. All three networks learned from 40 of these people. The app also knows the usual shapes of letters from them, as averages, and bends these to your style when it makes up a missing letter.</dd>
        <dt>PluColl</dt>
        <dd>Words written by 43 people, most of them joined up. L. Schomaker, Nijmegen University and Hewlett-Packard (1994), <a href="https://zenodo.org/records/7894283">zenodo.org/records/7894283</a>, <CcBy />. One of the networks that read letters and the one that cuts them apart learned from 33 of these people. For that we changed the data: we divided the words into letters and drew them again with other pens. The letters of these people are not in anybody’s font.</dd>
        <dt>Greater Poland handwriting dataset</dt>
        <dd>Scanned forms filled in by 300 people. J. Dzida, Adam Mickiewicz University (2026), <a href="https://zenodo.org/records/23070551">zenodo.org/records/23070551</a>, <CcBy />. One of the networks that read letters and the one that cuts them apart learned from 153 and 160 of these people. For that we changed the data: we removed printed lines and stains, cut out single letters, and put some of them next to each other as words. The letters of these people are not in anybody’s font.</dd>
        <dt>CSAFE Handwriting Database (Version 2)</dt>
        <dd>Scanned pages by 475 people. A. Crawford, A. Ray, A. Carriquiry, J. Kruse and M. Peterson, Center for Statistics and Applications in Forensic Evidence, Iowa State University (2026), <a href="https://doi.org/10.25380/iastate.10062203">doi.org/10.25380/iastate.10062203</a>, <CcBy />. One of the networks that read letters learned from one page each by 424 of these people. For that we changed the data: we cut out single letters. The others were kept back: we test with their pages, and we show the first lines of two, together with words in fonts made from them.</dd>
        <dt>GNHK (GoodNotes Handwriting Kollection)</dt>
        <dd>687 photos of handwritten notes from Europe, North America, Africa and Asia. A. W. C. Lee, J. Chung and M. Lee (2021), <a href="https://github.com/GoodNotes/GNHK-dataset">github.com/GoodNotes/GNHK-dataset</a>, <CcBy />. One of the networks that read letters learned from 379 of these photos. For that we changed the data: we cut out single letters. We test with others. The letters of these people are not in anybody’s font.</dd>
        <dt>Ink and Identity</dt>
        <dd>450 photos of handwriting. R. Malode, R. Jadhav, T. Suryvanshi, R. Kadam, G. Shinde, J. Deshmukh, M. Tripathi, G. Kaur, S. J. Mousavirad and G. Tejani (2025), <a href="https://data.mendeley.com/datasets/2nm9cp89df">data.mendeley.com/datasets/2nm9cp89df</a>, <CcBy />. One of the networks that read letters learned from 347 of these photos. For that we changed the data: we cut out single letters. We test with others. The letters of these people are not in anybody’s font.</dd>
        <dt>Alegreya Sans</dt>
        <dd>The typeface of this website, by Juan Pablo del Peral for Huerta Tipográfica, under the <a href="/type/OFL.txt">SIL Open Font License</a>.</dd>
        <dt>clipper2-ts</dt>
        <dd>Joins and cleans up outlines. By Angus Johnson, in TypeScript by Jeremy Tribby, under the Boost Software License.</dd>
        <dt>perfect-freehand</dt>
        <dd>Gives letters written on the screen the shape of a pen stroke. By Steve Ruiz, under the MIT licence.</dd>
        <dt>pdf-lib</dt>
        <dd>Makes the PDFs of labels and cards, and checks the printed sheet in our tests. By Andrew Dillon, under the MIT licence.</dd>
        <dt>Next.js, React and Tailwind CSS</dt>
        <dd>The website is built with them. All three are under the MIT licence.</dd>
      </dl>
      <p>The <a href="/third-party-licences.txt">full licences</a> of all code that this website sends to your browser are in one file.</p>
      <p>Calligraphr, Canva, Cricut and the other names on this website belong to their owners. This project is not connected with them.</p>
    </TextPage>
  );
}
