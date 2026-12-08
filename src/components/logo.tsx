/**
 * Kalibre amblemi: grafit zemin üzerinde üç boyutlu altın K.
 * Aynı çizim public/marka/*.svg ve public/icons/*.png dosyalarında da kullanılır.
 */
export function KalibreAmblem({ boyut = 32, className, zemin = true }: { boyut?: number; className?: string; zemin?: boolean }) {
  return (
    <svg width={boyut} height={boyut} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="kalibre-altin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7e09c" />
          <stop offset=".55" stopColor="#d4a64a" />
          <stop offset="1" stopColor="#9c7425" />
        </linearGradient>
        <linearGradient id="kalibre-grafit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2a30" />
          <stop offset="1" stopColor="#0c0c0e" />
        </linearGradient>
      </defs>
      {zemin && (
        <>
          <rect width="100" height="100" rx="24" fill="url(#kalibre-grafit)" />
          <rect x="1" y="1" width="98" height="98" rx="23" fill="none" stroke="#d4a64a" strokeOpacity=".25" />
        </>
      )}
      <g transform="translate(5,5)" fill="#5a4a2a">
        <path d="M22 18h13v60H22z" />
        <path d="M38 46 63 18h16L54 46z" />
        <path d="M38 52h16l25 26H63z" />
      </g>
      <g fill="url(#kalibre-altin)">
        <path d="M22 18h13v60H22z" />
        <path d="M38 46 63 18h16L54 46z" />
        <path d="M38 52h16l25 26H63z" />
      </g>
    </svg>
  );
}

/** Amblem + "Kalibre" yazısı */
export function KalibreLogo({ boyut = 32, alt = true, acik = false }: { boyut?: number; alt?: boolean; acik?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <KalibreAmblem boyut={boyut} className="shrink-0" />
      <span className="leading-none">
        <span className={acik ? "block font-extrabold tracking-tight text-grafit-900" : "block font-extrabold tracking-tight text-marka-100"} style={{ fontSize: boyut * 0.56 }}>
          Kalibre
        </span>
        {alt && (
          <span className={acik ? "mt-1 block text-[9px] font-semibold tracking-[0.28em] text-slate-500" : "mt-1 block text-[9px] font-semibold tracking-[0.28em] text-marka-300/70"}>
            İNŞAAT YÖNETİM SİSTEMİ
          </span>
        )}
      </span>
    </span>
  );
}
