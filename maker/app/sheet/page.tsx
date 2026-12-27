import { SiteFooter, SiteHeader } from "@/components/site/Chrome";
import Link from "@/components/site/Link";
import { Sheet } from "@/components/site/Sheet";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "/sheet/", "Handwriting font template (PDF, A4 and US Letter)",
  "A free handwriting template with a box for each character: letters, numbers, punctuation, accents or your own set. Print it, fill it in, take a photo.",
);
export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 md:py-12">
        <h1 className="text-large">Handwriting template to print</h1>
        <p className="mt-2 max-w-2xl text-lead">One box for each character, so nothing can be mixed up. Best for joined-up or very unusual writing, for children, and for special characters.</p>
        <Sheet />
        <p className="mt-16 max-w-2xl">No printer? <Link href="/make/">Copy six lines onto any paper instead</Link>, or <Link href="/make/#write">write on this screen</Link>.</p>
      </main>
      <SiteFooter />
    </>
  );
}
