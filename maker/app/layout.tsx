import type { Metadata, Viewport } from "next";
import { NAME, SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = { metadataBase: new URL(SITE), title: { default: NAME, template: `%s | ${NAME}` } };
export const viewport: Viewport = { themeColor: "#fcfcff", width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  // The app page notes on <html> that a saved font will open, before React starts.
  return <html lang="en" suppressHydrationWarning><body>{children}</body></html>;
}
