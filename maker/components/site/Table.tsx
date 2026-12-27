/** A table that turns every row into a small list on a phone. The roles keep it a table for screen readers. `heads` names the columns after the first. */
export function Table({ heads, rows, says }: { heads: readonly string[]; rows: readonly (readonly React.ReactNode[])[]; says?: string }) {
  return (
    <table role="table" aria-label={says} className="mt-5 w-full max-w-none! border-b border-rule text-left align-top max-md:block">
      <thead role="rowgroup" className="max-md:sr-only">
        <tr role="row">
          <td role="cell" className="w-1/4" />
          {heads.map((t) => <th role="columnheader" scope="col" key={t} className="py-3 pr-6">{t}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-md:block">
        {rows.map(([what, ...cells], n) => (
          <tr role="row" key={n} className="border-t border-rule max-md:block max-md:py-3">
            <th role="rowheader" scope="row" className="py-3 pr-6 align-top max-md:block max-md:p-0">{what}</th>
            {cells.map((c, i) => (
              <td role="cell" key={heads[i]} className="py-3 pr-6 align-top max-md:grid max-md:grid-cols-[8.5rem_1fr] max-md:gap-x-3 max-md:p-0 max-md:py-1">
                <span aria-hidden="true" className="text-soft md:hidden">{heads[i]}</span>
                <span>{c}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A picture with a sentence below it. `size` keeps the page from jumping while it loads. */
export function Picture({ src, alt, size: [width, height], soon = false, children }: { src: string; alt: string; size: [number, number]; /** Seen without scrolling. */ soon?: boolean; children: React.ReactNode }) {
  return (
    <figure className="mt-6 max-w-[44rem]!">
      {/* eslint-disable-next-line @next/next/no-img-element -- the site is plain files, there is no server that could resize */}
      <img src={src} alt={alt} width={width} height={height} loading={soon ? undefined : "lazy"} decoding="async" className="h-auto w-full rounded-sheet" />
      <figcaption className="mt-2 max-w-[32rem] text-small text-soft">{children}</figcaption>
    </figure>
  );
}
