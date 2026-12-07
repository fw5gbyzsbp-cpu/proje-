import { Check, Clock, X } from "lucide-react";
import clsx from "clsx";
import type { Asama } from "@/modules/satinalma/hesap";

const RENK = {
  tamam: "border-emerald-200 bg-emerald-50 text-emerald-800",
  aktif: "border-amber-300 bg-amber-50 text-amber-900 ring-2 ring-amber-200",
  bekliyor: "border-slate-200 bg-white text-slate-400",
  red: "border-red-200 bg-red-50 text-red-700",
} as const;

const IKON = { tamam: Check, aktif: Clock, bekliyor: null, red: X } as const;

/** Talep → Onay → Teklifler → Kıyas → Sipariş → Teslim durum kutucukları */
export function AsamaKutulari({ asamalar, kucuk }: { asamalar: Asama[]; kucuk?: boolean }) {
  if (kucuk) {
    return (
      <div className="flex items-center gap-1" aria-label={asamalar.map((a) => `${a.ad}: ${a.detay ?? a.durum}`).join(", ")}>
        {asamalar.map((a) => (
          <span key={a.ad} title={`${a.ad}${a.detay ? ` — ${a.detay}` : ""}`} className={clsx("h-2 w-6 rounded-full", a.durum === "tamam" ? "bg-emerald-500" : a.durum === "aktif" ? "bg-amber-400" : a.durum === "red" ? "bg-red-500" : "bg-slate-200")} />
        ))}
      </div>
    );
  }
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {asamalar.map((a, i) => {
        const Ikon = IKON[a.durum];
        return (
          <li key={a.ad} data-asama={a.ad} data-durum={a.durum} className={clsx("relative rounded-xl border px-3 py-2.5", RENK[a.durum])}>
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className={clsx("grid size-5 place-items-center rounded-full text-[11px]", a.durum === "bekliyor" ? "bg-slate-100 text-slate-400" : "bg-white/70")}>
                {Ikon ? <Ikon className="size-3.5" /> : i + 1}
              </span>
              {a.ad}
            </div>
            <div className="mt-1 min-h-4 truncate text-xs">{a.detay ?? (a.durum === "bekliyor" ? "Bekliyor" : "")}</div>
          </li>
        );
      })}
    </ol>
  );
}
