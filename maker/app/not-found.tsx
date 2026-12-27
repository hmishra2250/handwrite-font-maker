import type { Metadata } from "next";
import { TextPage } from "@/components/site/Guide";
import Link from "@/components/site/Link";

export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <TextPage title="There is no page at this address" lead="The link may be old, or the address has a typing mistake.">
      <ul>
        <li><Link href="/make/">Make a font</Link> from a photo of your handwriting. Fonts you made before are there too, if you use the same browser.</li>
        <li><Link href="/sheet/">Print a sheet</Link> with a box for each letter.</li>
        <li><Link href="/guides/">Read the guides</Link> to installing and using your font.</li>
      </ul>
    </TextPage>
  );
}
