import { checkedOn, TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { Table } from "@/components/site/Table";
import { CODE, pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "/calligraphr-alternative/", "A free Calligraphr alternative without a template",
  `Price, account, templates, characters, ligatures and where your work is kept: this tool next to Calligraphr’s free and Pro plans, as of ${checkedOn}.`,
);

const TOOLS = ["This tool", "Calligraphr Free", "Calligraphr Pro"];
const ROWS: [what: string, here: string, free: string, pro: string][] = [
  ["Price", "Free", "Free", "10 US dollars for one month, or 6 US dollars a month for six months"],
  ["Account", "None", "Needed", "Needed"],
  ["How you start", "With a photo of six handwritten lines, a page you already have, a printed sheet, or writing on the screen", "With a template that you print, fill in, scan or photograph, and upload", "As in the free plan"],
  ["Number of fonts", "No set limit", "No limit, but one at a time", "No limit, up to 20 at a time"],
  ["Characters in a font", "No set limit", "Up to 75", "Up to 600"],
  ["Versions of a letter that take turns", "Up to 4", "Up to 2", "Up to 15"],
  ["Joined pairs of letters (ligatures)", "No", "No", "Yes"],
  ["Space around single letters", "Measured from your writing, and you can change it", "Cannot be changed", "You can change it"],
  ["Files", "TTF, OTF and WOFF2, and a profile for iPhone and iPad", "TTF and OTF", "TTF and OTF"],
  ["Where your work is kept", "In your browser, and in a file if you save one", "In your browser", "In your browser and on Calligraphr’s server"],
];

export default function Page() {
  return (
    <TextPage title="This tool and Calligraphr compared" lead="Both turn your handwriting into an ordinary font file. Calligraphr starts from a template, and its paid plan can do more, such as joined letters. This tool starts from a photo of six lines and is free.">
      <h2>Side by side</h2>
      <Table heads={TOOLS} rows={ROWS} />

      <h2>Choose Calligraphr if</h2>
      <ul>
        <li>you want joined pairs of letters, such as tt or oo, drawn the way you write them (Pro plan)</li>
        <li>you want many versions of every letter (up to 15 in the Pro plan)</li>
        <li>you want to retouch letters in an image editor, or to set the size of the boxes on the template</li>
        <li>you want your fonts on a server, so that you can go on with them on another computer (Pro plan)</li>
        <li>you would like the website in German, Spanish or French</li>
      </ul>
      <p>You can pay for the Pro plan once, without a subscription. Calligraphr promises your money back if you are not satisfied.</p>

      <h2>Choose this tool if</h2>
      <ul>
        <li>you would rather copy six lines, or write on the screen, than print and fill in a template</li>
        <li>you do not want to make an account or upload your handwriting: here, your own device reads the photo</li>
        <li>you need more than 75 characters in a font, or want to work on several fonts at the same time, and do not want to pay</li>
        <li>you want accents and missing letters made for you in your style</li>
        <li>you want to make a font from <Link href="/font-from-old-letters/">a page that is already written</Link>, such as an old letter</li>
        <li>you want to read <a href={CODE}>the source code</a></li>
      </ul>

      <h2>Other free tools</h2>
      <p>This is not the only free one. If you like templates, <a href="https://handwritingfontmaker.com/">Handwriting Font Maker</a>, <a href="https://hedgehox.com/lab/handwriting-font-generator/">Hedgehox</a> and <a href="https://inktype.cc/">inktype.cc</a> work with a printed sheet, are free and need no account. In <Link href="/accuracy/">our test</Link> they read their sheets as well as ours. With plain paper, InkToType got every letter of a clean scan right, as ours did. On photos of whole pages, which were made by computer, ours read far more than any other tool we tried.</p>

      <h2>What is the same</h2>
      <p>Both give you standard font files. They belong to you, and you may use them for things you sell. Fonts from either tool work in the same programs, so our <Link href="/guides/">guides</Link> to installing and using them fit both. Neither works in Google Docs, which takes no fonts of your own.</p>

      <h2>How we compared</h2>
      <p>We make this tool and have no connection with Calligraphr, so read its own pages too. On {checkedOn} we read what they say about <a href="https://www.calligraphr.com/en/pricing/">prices</a>, <a href="https://www.calligraphr.com/en/features/">features</a> and <a href="https://www.calligraphr.com/en/docs/faq/">common questions</a>. We compared what each tool offers. We did not judge how the finished fonts look.</p>
      <p>Is something here wrong or out of date? <a href={`${CODE}/issues`}>Tell us on GitHub</a>.</p>
    </TextPage>
  );
}
