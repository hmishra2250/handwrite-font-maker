"use client";

import { useMemo, useSyncExternalStore } from "react";
import { qrCode } from "@/lib/sheet/qr";
import { SITE } from "@/lib/site";

const never = () => () => {}, EDGE = 4;
/** On a computer: a code that opens the app on the phone, where the camera is. It holds this address and nothing else. */
export function OnPhone({ className = "" }: { className?: string }) {
  const site = useSyncExternalStore(never, () => location.origin, () => SITE), address = `${site}/make/`;
  const { side, path } = useMemo(() => {
    const dots = qrCode(address);
    return { side: dots.length + 2 * EDGE, path: dots.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + EDGE} ${y + EDGE}h1v1h-1z` : ""))).join("") };
  }, [address]);
  return (
    <div className={`flex items-center gap-4 pointer-coarse:hidden ${className}`}>
      <svg viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" role="img" aria-label="QR code with the address of this app" className="size-34 shrink-0 rounded-sheet bg-white shadow-[inset_0_0_0_1px_var(--color-rule)]"><path d={path} fill="var(--color-ink)" /></svg>
      <p>Or go on with your phone: point its camera at this code, or open <span className="wrap-anywhere">{address.replace(/^https?:\/\/|\/$/g, "")}</span> there. The font is then made on the phone.</p>
    </div>
  );
}
