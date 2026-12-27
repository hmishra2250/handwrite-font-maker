"use client";

import { useEffect, useRef } from "react";

let open = 0, leaving: ReturnType<typeof setTimeout> | undefined;
const take = () => history.pushState({ over: true }, "");
/** While this is on the page, the back button calls `onBack` instead of leaving. */
export function Back({ onBack }: { onBack: () => void }) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    open++;
    clearTimeout(leaving);
    if (!history.state?.over) take();
    let pressed = false;
    const back = () => ((pressed = true), latest.current());
    window.addEventListener("popstate", back);
    return () => {
      open--;
      window.removeEventListener("popstate", back);
      // A moment later, because the next one of these may take over the place in the history.
      if (!pressed) leaving = setTimeout(leave);
    };
  }, []);
  return null;
}
function leave() {
  if (!history.state?.over) return;
  window.addEventListener("popstate", (e) => {
    // Nobody pressed a button here. One that has opened in the meantime needs a place of its own.
    e.stopImmediatePropagation();
    if (open) take();
  }, { once: true });
  history.back();
}
