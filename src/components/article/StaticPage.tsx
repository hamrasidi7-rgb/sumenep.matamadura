import Link from "next/link";

/** Static editorial pages. Their text is managed from the CMS from Tahap 5. */
export function StaticPage({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="container-site pt-8 md:pt-12">
      <article className="mx-auto max-w-[45rem]">
        <nav aria-label="Breadcrumb" className="meta">
          <Link href="/" className="link-underline inline-block py-1">
            Beranda
          </Link>
        </nav>
        <h1 className="headline-main mt-3">{title}</h1>
        <p className="editorial-lead mt-5">{intro}</p>
        <p className="mt-6 rounded-lg bg-warm px-4 py-3 font-sans text-sm text-muted">
          Naskah resmi halaman ini belum diterbitkan. Teks akan dikelola redaksi melalui CMS.
        </p>
      </article>
    </div>
  );
}
