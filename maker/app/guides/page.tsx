import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";
import { GUIDES } from "@/lib/guides";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "/guides/", "Guides: make, install and use your handwriting font",
  "How to photograph your handwriting, install the font on Windows, Mac, iPhone, iPad and Android, and use it in Word, Canva, Procreate and Cricut Design Space.",
);
export default function Page() {
  return (
    <TextPage title="Guides" lead="Make a font that looks like you, put it on your devices, and use it in the programs you know.">
      <ul className="mt-10! max-w-none! list-none! space-y-0! border-b border-rule pl-0!">
        {GUIDES.map((g) => (
          <li key={g.slug} className="grid gap-x-10 border-t border-rule py-4 lg:grid-cols-[1fr_1.1fr]">
            <Link href={`/guides/${g.slug}/`} className="text-lead font-bold">{g.title}</Link>
            <span>{g.says}</span>
          </li>
        ))}
      </ul>
      <p className="mt-10!">Only want a few words or a page in your handwriting? Here is <Link href="/text-to-handwriting/">how to turn text into handwriting</Link>, without installing anything.</p>
      <p>Still choosing a tool? Read <Link href="/calligraphr-alternative/">how this one compares with Calligraphr</Link>.</p>
    </TextPage>
  );
}
