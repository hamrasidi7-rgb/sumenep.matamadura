import Link from "next/link";
import { Search } from "lucide-react";

import type { Section } from "@/content/types";
import { SITE } from "@/lib/site";

import { MobileNavigation } from "./MobileNavigation";
import { PARENT_PORTAL_URL } from "./parent-portal";

/**
 * Editorial header for SUMENEP – Mata Madura (layout of 29 Nov 2026, restored).
 * - Top bar: two-tone "matamadura" wordmark in the top-left corner, linking to the
 *   parent portal https://matamaduranews.com/ (a plain <a>: it leaves this app);
 *   small "Kanal Sumenep" label on the right.
 * - Main row: search (left), centred "SUMENEP" masthead = channel home (center),
 *   hamburger menu (right).
 * - Off-white background (#F5F2ED). Fonts come from the editorial typography
 *   tokens (font-display = Source Serif 4, font-sans = Source Sans 3).
 * Rendered once by the (site) layout, so homepage, article, kanal/rubrik and every
 * other public page share it.
 */
export function SiteHeader({ sections }: { sections: Section[] }) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#DEDAD4] bg-[#F5F2ED]">
      {/* Top bar: parent portal wordmark, top-left corner */}
      <div data-header-topbar="" className="border-b border-[#DEDAD4]/80 bg-[#ECE8E0]">
        <div className="container-site flex min-h-9 items-center justify-between gap-3">
          <a
            href={PARENT_PORTAL_URL}
            title="Ke beranda utama Mata Madura (matamaduranews.com)"
            className="group -ml-1 inline-flex min-h-9 items-center gap-1.5 px-1 select-none"
          >
            <span
              data-parent-wordmark=""
              className="inline-flex items-baseline font-sans text-[1.0625rem] leading-none font-semibold tracking-[-0.025em] lowercase transition-opacity group-hover:opacity-85 md:text-[1.1875rem]"
            >
              <span className="text-[#171717]">mata</span>
              <span className="text-[#A6192E]">madura</span>
            </span>
            <span className="sr-only">: beranda utama Mata Madura</span>
            <span
              aria-hidden="true"
              className="font-sans text-xs font-medium text-[#66615B] opacity-0 transition-all duration-150 group-hover:-translate-x-0.5 group-hover:text-[#A6192E] group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              &larr;
            </span>
          </a>

          <span className="font-sans text-[0.6875rem] font-medium tracking-[0.08em] text-[#66615B] uppercase sm:text-xs">
            Kanal Sumenep
          </span>
        </div>
      </div>

      {/* Main row: search · SUMENEP · menu */}
      <div className="container-site">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center py-2.5 md:py-3.5 xl:py-4">
          {/* Search icon (left) */}
          <Link
            href="/cari"
            className="tap -ml-2.5 gap-2 justify-self-start rounded-full px-2.5 text-ink hover:text-brand"
            aria-label="Cari artikel"
          >
            <Search aria-hidden className="size-6 md:size-[1.375rem]" strokeWidth={2} />
            <span className="hidden font-sans text-sm font-medium lg:inline">Cari</span>
          </Link>

          {/* Centred SUMENEP masthead: channel home */}
          <Link
            href="/"
            className="group block justify-self-center py-0.5 transition-opacity hover:opacity-80"
            aria-label="SUMENEP: beranda Kanal Sumenep"
          >
            <div data-logo-wordmark="" className="flex flex-col items-center text-center select-none">
              <span
                data-logo-title=""
                className="font-display pl-[0.03em] text-[clamp(1.78125rem,3.3vw,2.4375rem)] leading-[0.95] font-normal tracking-[0.03em] text-[#171717] uppercase md:pl-[0.04em] md:tracking-[0.04em]"
              >
                SUMENEP
              </span>
            </div>
          </Link>

          {/* Hamburger menu (right) */}
          <div className="justify-self-end">
            <MobileNavigation sections={sections} />
          </div>
        </div>

        {/* Tagline for screen readers / SEO */}
        <p className="sr-only">{SITE.tagline}</p>
      </div>
    </header>
  );
}
