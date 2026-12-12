import Link from "next/link";
import { ChevronDown, FileBarChart, FileSpreadsheet, FileText, LayoutList } from "lucide-react";
import { butonSinifi } from "./ui";

const gun = (s: string, ekle: number) => new Date(Date.parse(`${s}T00:00:00Z`) + ekle * 86_400_000).toISOString().slice(0, 10);

/** Modül sayfalarındaki "Rapor" menüsü: seçili gün / hafta / ay, Excel ve günlük faaliyet raporu */
export function RaporLinki({ projeId, tur, tarih }: { projeId: string; tur: string; tarih?: string }) {
  const t = tarih && /^\d{4}-\d{2}-\d{2}$/.test(tarih) ? tarih : new Date().toISOString().slice(0, 10);
  const haftaBasi = gun(t, -((new Date(`${t}T00:00:00Z`).getUTCDay() + 6) % 7));
  const ayBasi = `${t.slice(0, 7)}-01`;
  const gecenAySonu = gun(ayBasi, -1);
  const gecenAyBasi = `${gecenAySonu.slice(0, 7)}-01`;
  const yol = `/projeler/${projeId}/raporlar/${tur}`;
  const q = (bas: string, bit: string) => `?bas=${bas}&bit=${bit}`;
  const satir = "flex min-h-10 items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50";
  return (
    <details className="group relative print:hidden" data-rapor-menu>
      <summary className={`${butonSinifi("ikincil")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <FileBarChart className="size-4" /> Rapor <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute left-0 z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] sm:right-0 sm:left-auto overflow-hidden rounded-xl bg-white py-1 shadow-lg ring-1 ring-slate-200">
        <div className="px-3 pt-1 pb-0.5 text-xs font-medium text-slate-500">Ekranda gör, yazdır, gönder</div>
        <Link href={`${yol}${q(t, t)}`} className={satir}><FileText className="size-4 text-slate-400" /> Seçili gün</Link>
        <Link href={`${yol}${q(haftaBasi, t)}`} className={satir}><FileText className="size-4 text-slate-400" /> Bu hafta</Link>
        <Link href={`${yol}${q(ayBasi, t)}`} className={satir}><FileText className="size-4 text-slate-400" /> Bu ay</Link>
        <Link href={`${yol}${q(gecenAyBasi, gecenAySonu)}`} className={satir}><FileText className="size-4 text-slate-400" /> Geçen ay</Link>
        <div className="my-1 border-t border-slate-100" />
        <a href={`/api/rapor/${tur}?projeId=${projeId}&bas=${ayBasi}&bit=${t}`} className={satir}><FileSpreadsheet className="size-4 text-emerald-600" /> Bu ay · Excel indir</a>
        <Link href={`/projeler/${projeId}/gunluk-rapor?tarih=${t}`} className={satir}><FileText className="size-4 text-marka-600" /> Günlük faaliyet raporu</Link>
        <Link href={`/projeler/${projeId}/raporlar`} className={satir}><LayoutList className="size-4 text-slate-400" /> Tüm raporlar</Link>
      </div>
    </details>
  );
}
