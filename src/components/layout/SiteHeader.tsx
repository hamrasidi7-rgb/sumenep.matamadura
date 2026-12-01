import Link from "next/link";
import { Search } from "lucide-react";

import type { Section } from "@/content/types";
import { SITE } from "@/lib/site";

import { MobileNavigation } from "./MobileNavigation";
import { PARENT_PORTAL_URL } from "./parent-portal";

/**
 * Editorial header for SUMENEP – Mata Madura (owner's design "pilihan 1", 1 Dec 2026).
 * One row, three columns:
 * - left: two-tone "matamadura" wordmark ("mata" black, "madura" Mata Madura red), a plain
 *   <a> to the parent portal https://matamaduranews.com/ (it leaves this app);
 * - centre: "SUMENEP" masthead, the channel identity, exactly centred (equal side columns);
 * - right: search and the hamburger menu.
 * The wordmark keeps the size and weight it had under SUMENEP before, so the identity reads
 * the same; it is no longer repeated under the masthead. Off-white background (#F5F2ED).
 * Fonts come from the editorial typography tokens (font-display = Source Serif 4,
 * font-sans = Source Sans 3). Rendered once by the (site) layout: homepage, articles,
 * kanal/rubrik and every other public page share it.
 */
export function SiteHeader({ sections }: { sections: Section[] }) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#DEDAD4] bg-[#F5F2ED]">
      <div className="container-site">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center py-2.5 md:py-3.5 xl:py-4">
          {/* Parent portal wordmark (left) */}
          <a
            href={PARENT_PORTAL_URL}
            title="Ke beranda utama Mata Madura (matamaduranews.com)"
            className="group -ml-1 inline-flex min-h-11 items-center justify-self-start px-1 select-none"
          >
            <span
              data-parent-wordmark=""
              className="inline-flex items-baseline font-sans text-[clamp(0.96875rem,1.6vw,1.25rem)] leading-none font-semibold tracking-[-0.01em] lowercase transition-opacity group-hover:opacity-80 max-[359px]:text-[0.875rem]"
            >
              <span className="text-[#171717]">mata</span>
              <span className="text-[#A6192E]">madura</span>
            </span>
            <span className="sr-only">: beranda utama Mata Madura</span>
          </a>

          {/* Centred SUMENEP masthead: channel home */}
          <Link
            href="/"
            className="group block justify-self-center py-0.5 transition-opacity hover:opacity-80"
            aria-label="SUMENEP: beranda Kanal Sumenep"
          >
            <div data-logo-wordmark="" className="flex flex-col items-center text-center select-none">
              <span
                data-logo-title=""
                className="font-display pl-[0.03em] text-[clamp(1.78125rem,3.3vw,2.4375rem)] leading-[0.95] font-normal tracking-[0.03em] text-[#171717] uppercase max-[359px]:text-[1.375rem] md:pl-[0.04em] md:tracking-[0.04em]"
              >
                SUMENEP
              </span>
            </div>
          </Link>

          {/* Search + hamburger menu (right) */}
          <div className="flex items-center justify-self-end">
            <Link href="/cari" className="tap gap-2 rounded-full px-2.5 text-ink hover:text-brand" aria-label="Cari artikel">
              <span className="hidden font-sans text-sm font-medium lg:inline">Cari</span>
              <Search aria-hidden className="size-6 md:size-[1.375rem]" strokeWidth={2} />
            </Link>
            <MobileNavigation sections={sections} />
          </div>
        </div>

        {/* Tagline for screen readers / SEO */}
        <p className="sr-only">{SITE.tagline}</p>
      </div>
    </header>
  );
}
