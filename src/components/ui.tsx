import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { RaporGonder } from "./rapor-gonder";

export { clsx };

const btnStil = {
  birincil: "bg-linear-to-br from-marka-300 to-marka-500 text-marka-950 shadow-sm ring-1 ring-inset ring-marka-600/30 hover:from-marka-400 hover:to-marka-600 focus-visible:outline-marka-600",
  ikincil: "bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
  tehlike: "bg-red-600 text-white hover:bg-red-700",
  hayalet: "text-slate-600 hover:bg-slate-100",
} as const;

export type ButonTuru = keyof typeof btnStil;

export function butonSinifi(tur: ButonTuru = "birincil", kucuk = false) {
  return clsx(
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2",
    kucuk ? "px-2.5 py-1.5 text-xs" : "px-4 py-2.5 text-sm min-h-10",
    btnStil[tur],
  );
}

export function Buton({ tur = "birincil", kucuk, className, ...p }: ComponentProps<"button"> & { tur?: ButonTuru; kucuk?: boolean }) {
  return <button className={clsx(butonSinifi(tur, kucuk), className)} {...p} />;
}

export function ButonLink({ tur = "ikincil", kucuk, className, ...p }: ComponentProps<typeof Link> & { tur?: ButonTuru; kucuk?: boolean }) {
  return <Link className={clsx(butonSinifi(tur, kucuk), className)} {...p} />;
}

const girdiStil =
  "block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-marka-500 min-h-10 disabled:bg-slate-50 disabled:text-slate-500";

export function Girdi({ className, ...p }: ComponentProps<"input">) {
  return <input className={clsx(girdiStil, className)} {...p} />;
}

export function SayiGirdi({ className, ...p }: ComponentProps<"input">) {
  return <input inputMode="decimal" autoComplete="off" className={clsx(girdiStil, "rakam text-right", className)} {...p} />;
}

export function Secim({ className, ...p }: ComponentProps<"select">) {
  return <select className={clsx(girdiStil, "pr-8", className)} {...p} />;
}

export function MetinAlani({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea className={clsx(girdiStil, "min-h-20", className)} {...p} />;
}

export function Alan({ etiket, ipucu, children, className, zorunlu }: { etiket: string; ipucu?: string; children: ReactNode; className?: string; zorunlu?: boolean }) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {etiket}
        {zorunlu && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {ipucu && <span className="mt-1 block text-xs text-slate-500">{ipucu}</span>}
    </label>
  );
}

export function Onay({ etiket, ...p }: ComponentProps<"input"> & { etiket: string }) {
  return (
    <label className="inline-flex min-h-10 items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 rounded border-slate-300 text-marka-600 focus:ring-marka-500" {...p} />
      {etiket}
    </label>
  );
}

export function Kart({ baslik, aciklama, eylem, children, className, govdeSinifi }: { baslik?: ReactNode; aciklama?: ReactNode; eylem?: ReactNode; children?: ReactNode; className?: string; govdeSinifi?: string }) {
  return (
    <section className={clsx("min-w-0 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200", className)}>
      {(baslik || eylem) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            {baslik && <h2 className="text-sm font-semibold text-slate-900">{baslik}</h2>}
            {aciklama && <p className="mt-0.5 text-xs text-slate-500">{aciklama}</p>}
          </div>
          {eylem}
        </header>
      )}
      <div className={clsx("p-4", govdeSinifi)}>{children}</div>
    </section>
  );
}

/** gonder: sayfayı yöneticiye / WhatsApp'a gönderme düğmesi (varsayılan açık) */
export function SayfaBasligi({ baslik, ust, aciklama, eylem, gonder = true }: { baslik: ReactNode; ust?: ReactNode; aciklama?: ReactNode; eylem?: ReactNode; gonder?: boolean }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {ust && <div className="mb-1 text-xs text-slate-500">{ust}</div>}
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{baslik}</h1>
        {aciklama && <p className="mt-1 text-sm text-slate-600">{aciklama}</p>}
      </div>
      {(eylem || gonder) && <div className="flex flex-wrap gap-2">{eylem}{gonder && <RaporGonder />}</div>}
    </div>
  );
}

const rozetStil = {
  gri: "bg-slate-100 text-slate-700",
  yesil: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  sari: "bg-amber-50 text-amber-800 ring-amber-600/20",
  kirmizi: "bg-red-50 text-red-700 ring-red-600/20",
  mavi: "bg-sky-50 text-sky-700 ring-sky-600/20",
  turuncu: "bg-marka-50 text-marka-700 ring-marka-600/20",
} as const;

export function Rozet({ renk = "gri", children }: { renk?: keyof typeof rozetStil; children: ReactNode }) {
  return <span className={clsx("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-transparent whitespace-nowrap", rozetStil[renk])}>{children}</span>;
}

export function Tablo({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("max-w-full overflow-x-auto", className)}>
      <table className="min-w-full text-sm [&_td]:px-3 [&_td]:py-2 [&_td.text-right]:whitespace-nowrap [&_th]:px-3 [&_th]:py-2 [&_th:not(.text-right)]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-slate-500 [&_thead]:bg-slate-50 [&_tbody_tr]:border-t [&_tbody_tr]:border-slate-100 [&_tfoot]:border-t-2 [&_tfoot]:border-slate-200 [&_tfoot]:font-semibold">
        {children}
      </table>
    </div>
  );
}

export function BosDurum({ baslik, aciklama, children }: { baslik: string; aciklama?: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center">
      <p className="text-sm font-medium text-slate-700">{baslik}</p>
      {aciklama && <p className="mt-1 text-sm text-slate-500">{aciklama}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Uyari({ tur = "bilgi", children }: { tur?: "bilgi" | "uyari" | "hata" | "basari"; children: ReactNode }) {
  const s = { bilgi: "bg-sky-50 text-sky-800 ring-sky-200", uyari: "bg-amber-50 text-amber-900 ring-amber-200", hata: "bg-red-50 text-red-800 ring-red-200", basari: "bg-emerald-50 text-emerald-800 ring-emerald-200" }[tur];
  return <div className={clsx("rounded-lg px-3 py-2 text-sm ring-1 ring-inset", s)}>{children}</div>;
}

/** <details> tabanlı açılır panel — JS gerektirmez */
export function Acilir({ ozet, children, acik, className }: { ozet: ReactNode; children: ReactNode; acik?: boolean; className?: string }) {
  return (
    <details open={acik} className={clsx("group", className)}>
      <summary className="select-none">{ozet}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

export function Istatistik({ etiket, deger, alt, renk }: { etiket: string; deger: ReactNode; alt?: ReactNode; renk?: "kirmizi" | "yesil" }) {
  return (
    <div data-ozet={etiket} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="text-xs font-medium text-slate-500">{etiket}</div>
      <div data-ozet-deger className={clsx("rakam mt-1 text-lg font-semibold sm:text-xl", renk === "kirmizi" && "text-red-600", renk === "yesil" && "text-emerald-600")}>{deger}</div>
      {alt && <div data-ozet-alt className="mt-0.5 text-xs text-slate-500">{alt}</div>}
    </div>
  );
}
