import type { Metadata, Viewport } from "next";
import { Literata, Source_Sans_3, Source_Serif_4 } from "next/font/google";

import { ChatorWidget } from "@/components/chator/ChatorWidget";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getSections } from "@/lib/content";
import { IS_PRODUCTION_SITE, SITE } from "@/lib/site";

import "./globals.css";

const sourceSerif4 = Source_Serif_4({
  weight: ["400", "500"],
  subsets: ["latin"],
  style: ["normal"],
  variable: "--font-source-serif-4",
  display: "swap",
  preload: true,
});

// 700 is for bold runs in article body (RichInline renders `font-bold`); without it the
// browser synthesises a faux bold. Not preloaded, so the file is fetched only when used.
const literata = Literata({
  weight: ["400", "700"],
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-literata",
  display: "swap",
  preload: false,
});

const sourceSans3 = Source_Sans_3({
  weight: "variable",
  subsets: ["latin"],
  style: ["normal"],
  variable: "--font-source-sans-3",
  display: "swap",
  preload: true,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} · ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: SITE.locale,
    images: [{ url: "/og-default.png", width: 1200, height: 630, alt: SITE.name }],
  },
  twitter: { card: "summary_large_image" },
  // Staging (default) is never indexed. Only NEXT_PUBLIC_SITE_ENV=production lifts this.
  robots: IS_PRODUCTION_SITE ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const sections = await getSections();
  return (
    <html lang="id" data-scroll-behavior="smooth" className={`${sourceSerif4.variable} ${literata.variable} ${sourceSans3.variable}`}>
      <body>
        <a
          href="#konten"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-paper focus:px-4 focus:py-2 focus:shadow"
        >
          Lewati ke konten
        </a>
        <SiteHeader sections={sections} />
        <main id="konten">{children}</main>
        <SiteFooter sections={sections} />
        <ChatorWidget />
      </body>
    </html>
  );
}
