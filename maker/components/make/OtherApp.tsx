"use client";

import { useSyncExternalStore } from "react";
import { insideAnotherApp } from "./install";

const never = () => () => {};
/** For people who tapped a link in Instagram and the like, best before they put work into a font that they could not save there. */
export function OtherApp({ className = "" }: { className?: string }) {
  const inside = useSyncExternalStore(never, insideAnotherApp, () => false);
  return inside && <p className={`rounded-control bg-mark/45 p-4 ${className}`}>This page is open inside another app, where a font often cannot be saved. Open it in your browser instead: the menu of the app has an entry for that.</p>;
}
