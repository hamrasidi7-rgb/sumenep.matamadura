import type { Metadata, Viewport } from "next";
import { Literata, Source_Sans_3, Source_Serif_4 } from "next/font/google";
import Script from "next/script";

import { ChatorWidget } from "@/components/chator/ChatorWidget";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { resolveSiteUrl } from "@/lib/base-path";
import { getSections } from "@/lib/content";
import { IS_PRODUCTION_SITE, SITE } from "@/lib/site";

import "./globals.css";

// Google Analytics 4 property of Mata Madura (the same one as the WordPress site),
// restored from the VPS release of 29 Nov 2026. Public pages only: the CMS has its
// own layout and a strict CSP.
const GA4_MEASUREMENT_ID = "G-BHXMGNER25";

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
    images: [{ url: resolveSiteUrl("/og-default.png", SITE.url), width: 1200, height: 630, alt: SITE.name }],
  },
  twitter: { card: "summary_large_image" },
  // Staging (default) is never indexed. Only NEXT_PUBLIC_SITE_ENV=production lifts this.
  robots: IS_PRODUCTION_SITE
    ? {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
        googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
      }
    : { index: false, follow: false },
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
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}`} strategy="afterInteractive" />
        <Script id="ga4-matamaduranews" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag("js", new Date());
gtag("config", "${GA4_MEASUREMENT_ID}", { page_path: window.location.pathname + window.location.search });`}
        </Script>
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
