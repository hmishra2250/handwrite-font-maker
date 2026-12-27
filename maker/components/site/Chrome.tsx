import { CODE, MAKER, NAME } from "@/lib/site";
import Link from "./Link";

/** `onMake`: what the link to the app does inside the app itself, where it would lead to the address that is open already. */
export function SiteHeader({ onMake }: { onMake?: () => void }) {
  return (
    <header className="no-print border-b border-rule bg-paper">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 py-2 sm:px-8">
        <Link href="/" className="mr-auto py-2 text-lead font-bold text-ink no-underline">{NAME}</Link>
        <Link href="/make/" className="py-2" onClick={onMake && ((e) => (e.preventDefault(), onMake()))}>Make a font</Link>
        <Link href="/sheet/" className="py-2">Print a sheet</Link>
        <Link href="/guides/" className="py-2">Guides</Link>
      </nav>
    </header>
  );
}
export function SiteFooter() {
  return (
    <footer className="no-print mt-24 border-t border-rule bg-wash">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-8 gap-y-1 px-4 py-8 sm:px-8">
        <p className="mr-auto max-w-md">{NAME} is free and open source. Everything happens in your browser, so your handwriting stays with you. Made by <a href={MAKER.url}>{MAKER.name}</a>.</p>
        <Link href="/guides/" className="py-1">Guides</Link>
        <Link href="/text-to-handwriting/" className="py-1">Text to handwriting</Link>
        <Link href="/font-from-old-letters/" className="py-1">Old letters</Link>
        <Link href="/accuracy/" className="py-1">Test results</Link>
        <Link href="/how-it-works/" className="py-1">How it works</Link>
        <Link href="/privacy/" className="py-1">Privacy</Link>
        <Link href="/about/" className="py-1">About and credits</Link>
        <a href={CODE} className="py-1">Source code</a>
      </div>
    </footer>
  );
}
