"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {}, tooOld = () => typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined";
/** Everything happens in the browser. Whoever has none that can do it should know before they copy six lines. */
export function Needs() {
  const old = useSyncExternalStore(never, tooOld, () => false);
  return (
    <>
      <noscript><p className="mb-4 rounded-control bg-mark/45 p-4">This page needs JavaScript, because your photo is read on your own device.</p></noscript>
      {old && <p className="mb-4 rounded-control bg-mark/45 p-4">This browser is too old to read a photo. Update it, or use Chrome or Edge 112, Safari 16.4, Firefox 114, Samsung Internet 23 or a newer one.</p>}
    </>
  );
}
