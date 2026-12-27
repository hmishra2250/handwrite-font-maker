import { COPY_LINES } from "@/lib/lines";

/** What to copy, on the same kind of paper people will write on. */
export function SixLines({ className = "" }: { className?: string }) {
  return (
    <div className={`ruled relative rounded-sheet shadow-[0_1px_2px_rgb(44_26_120/.12),0_8px_24px_rgb(44_26_120/.1)] ${className}`} style={{ "--drop": "24px", backgroundColor: "var(--color-paper)" } as React.CSSProperties}>
      <div aria-hidden="true" className="absolute inset-y-0 left-5 w-px bg-margin sm:left-12" />
      <ol className="py-8 pr-3 pl-8 text-[clamp(1rem,4.1vw,1.4rem)] leading-8 lining-nums font-medium text-text sm:pr-4 sm:pl-16">
        {COPY_LINES.map((l) => <li key={l} className="whitespace-pre-wrap [word-spacing:.12em]">{l}</li>)}
      </ol>
    </div>
  );
}
