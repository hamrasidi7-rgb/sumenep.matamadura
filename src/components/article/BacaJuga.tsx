import Link from "next/link";

import type { BacaJugaItem } from "@/lib/baca-juga";
import { withBasePath } from "@/lib/base-path";
import { formatDate } from "@/lib/format";

/**
 * Komponen "Baca Juga" global mengikuti desain situs utama Mata Madura:
 * label "BACA JUGA" berbilah merah kiri, daftar maks. 3 artikel, foto kiri 3:2,
 * kategori merah, judul editorial, dan tanggal terbit.
 */
export function BacaJuga({
  items,
  position,
}: {
  items: readonly BacaJugaItem[];
  position: 1 | 2;
}) {
  const capped = items.slice(0, 3);
  if (capped.length === 0) return null;

  const labelId = position === 1 ? "mm-bacajuga-label-1" : "mm-bacajuga-label-2";

  return (
    <aside
      className={`mm-bacajuga${position === 2 ? " mm-bacajuga--2" : ""}`}
      data-baca-juga={position}
      aria-labelledby={labelId}
    >
      <div className="mm-bacajuga__label" id={labelId}>
        Baca Juga
      </div>
      <ul className="mm-bacajuga__list">
        {capped.map((item) => {
          const href = `/artikel/${item.slug}`;
          const imgSrc = withBasePath(item.hero.src);
          return (
            <li key={item.slug} className="mm-bacajuga__item" data-baca-juga-slug={item.slug}>
              <Link href={href} className="mm-bacajuga__link">
                <span className="mm-bacajuga__thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgSrc}
                    alt={item.hero.alt || item.title}
                    width={item.hero.width || 180}
                    height={item.hero.height || 120}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <span className="mm-bacajuga__body">
                  {item.section && <span className="mm-bacajuga__cat">{item.section.name}</span>}
                  <span className="mm-bacajuga__headline">{item.title}</span>
                  <time className="mm-bacajuga__date" dateTime={item.publishedAt}>
                    {formatDate(item.publishedAt)}
                  </time>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
