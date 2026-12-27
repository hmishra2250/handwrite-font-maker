import { Studio } from "@/components/make/Studio";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "/make/", "Make your handwriting font",
  "Copy six short lines, take a photo and type in your own handwriting. Free, without an account, and the photo stays on your device.",
);
export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: 'if(location.hash.length>1)document.documentElement.dataset.opens=""' }} />
      <Studio />
    </>
  );
}
