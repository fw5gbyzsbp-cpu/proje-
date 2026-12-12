"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import clsx from "clsx";
import { KalibreAmblem } from "@/components/logo";
import {
  BadgeCheck, Building2, Calculator, ClipboardList, FileClock, FolderKanban, HardHat, KeyRound, LayoutDashboard, ShoppingCart,
  Menu as MenuIcon, MonitorSmartphone, Settings, ShieldCheck, Users, X, FileSignature, Landmark, IdCard, Bell, Warehouse, House, Wallet, RefreshCw } from "lucide-react";

const IKONLAR = {
  panel: LayoutDashboard, proje: FolderKanban, poz: Calculator, cari: Building2, saha: HardHat,
  onay: BadgeCheck, satinalma: ShoppingCart, kullanici: Users, rol: ShieldCheck, oturum: MonitorSmartphone, lisans: KeyRound, ayar: Settings, denetim: FileClock, rapor: ClipboardList, sozlesme: FileSignature, finans: Landmark, ik: IdCard, bildirim: Bell, depo: Warehouse, satis: House, bordro: Wallet, guncelleme: RefreshCw,
};

export type MenuOgesi = { href: string; etiket: string; ikon: keyof typeof IKONLAR; yakinda?: boolean; rozet?: number };
export type MenuGrubu = { baslik: string; ogeler: MenuOgesi[] };

export function YanMenu({ gruplar, ust, alt }: { gruplar: MenuGrubu[]; ust: ReactNode; alt: ReactNode }) {
  const [acik, setAcik] = useState(false);
  const yol = usePathname();
  const eslesir = (h: string) => (h === "/" ? yol === "/" : yol === h || yol.startsWith(h + "/"));
  // En uzun eşleşen menü öğesi seçili görünür (/ik/bordro açıkken /ik değil)
  const enIyi = gruplar.flatMap((g) => g.ogeler.map((o) => o.href)).filter(eslesir).sort((a, b) => b.length - a.length)[0];
  const aktif = (h: string) => h === enIyi;

  const icerik = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-4">
        <KalibreAmblem boyut={34} className="shrink-0" />
        <div className="min-w-0 leading-tight">
          <div className="text-base font-extrabold tracking-tight text-marka-100">Kalibre</div>
          <div className="truncate text-[11px] text-slate-400">{ust}</div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {gruplar.map((g) => (
          <div key={g.baslik} className="mb-4">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{g.baslik}</div>
            {g.ogeler.map((o) => {
              const Ikon = IKONLAR[o.ikon];
              return o.yakinda ? (
                <div key={o.href} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600" title="Sonraki fazda">
                  <Ikon className="size-4" /> {o.etiket} <span className="ml-auto rounded bg-white/5 px-1.5 text-[10px] text-slate-400">yakında</span>
                </div>
              ) : (
                <Link key={o.href} href={o.href} onClick={() => setAcik(false)}
                  className={clsx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm", aktif(o.href) ? "bg-marka-400/12 text-marka-300 ring-1 ring-inset ring-marka-400/20" : "text-slate-300 hover:bg-white/5 hover:text-white")}>
                  <Ikon className="size-4" /> {o.etiket}
                  {o.rozet ? <span data-menu-rozet={o.href} className="ml-auto rounded-full bg-marka-500 px-2 py-0.5 text-[11px] font-bold text-marka-950">{o.rozet}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">{alt}</div>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:hidden print:hidden">
        <button onClick={() => setAcik(true)} className="-ml-2 rounded-lg p-2 hover:bg-slate-100" aria-label="Menüyü aç"><MenuIcon className="size-5" /></button>
        <KalibreAmblem boyut={26} /><span className="text-sm font-extrabold tracking-tight">Kalibre</span>
      </div>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-linear-to-b from-grafit-800 to-grafit-950 lg:block print:hidden">{icerik}</aside>
      {acik && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setAcik(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-linear-to-b from-grafit-800 to-grafit-950">
            <button onClick={() => setAcik(false)} className="absolute right-2 top-3 rounded-lg p-2 text-slate-400 hover:text-white" aria-label="Kapat"><X className="size-5" /></button>
            {icerik}
          </aside>
        </div>
      )}
    </>
  );
}
