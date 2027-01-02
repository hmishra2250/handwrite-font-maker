"use client";

import { useRouter } from "next/navigation";
import { useDrop } from "@/components/make/PhotoInput";
import { Steps } from "@/components/make/Steps";
import { warmUp } from "@/lib/studio/client";
import { readFile } from "@/lib/studio/reading";
import { openWork } from "@/lib/studio/store";
import { useEffect } from "react";

/** The two steps on the home page. Choosing a photo goes to the app, where the reading is already under way. */
export function HomeSteps() {
  const router = useRouter(), away = () => router.push("/make/"), over = useDrop((f) => (openWork(null), void readFile(f), away()));
  useEffect(() => {
    router.prefetch("/make/");
    // The reader is small, but having it ready before the photo is chosen saves the wait on a slow line.
    const later = setTimeout(warmUp, 2500);
    return () => clearTimeout(later);
  }, [router]);
  return (
    <>
      {over && <div className="pointer-events-none fixed inset-3 z-20 grid place-items-center rounded-control border-4 border-dashed border-ink bg-paper/90 text-title">Drop your photo here</div>}
      <Steps onAway={away} onWrite={() => router.push("/make/#write")} />
    </>
  );
}
