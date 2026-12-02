import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { butonSinifi } from "./ui";

const gunEkle = (t: string, n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const bugunStr = () => new Date().toISOString().slice(0, 10);
export const gecerliTarih = (t?: string) => (t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : bugunStr());

/** Gün gezgini: ◀ 02.12.2026 Çarşamba ▶ + tarih seçici */
export function TarihGezgini({ yol, tarih, ekParam = {} }: { yol: string; tarih: string; ekParam?: Record<string, string> }) {
  const url = (t: string) => `${yol}?${new URLSearchParams({ ...ekParam, tarih: t })}`;
  const gun = new Date(`${tarih}T00:00:00Z`).toLocaleDateString("tr-TR", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={url(gunEkle(tarih, -1))} className={butonSinifi("ikincil")} aria-label="Önceki gün"><ChevronLeft className="size-4" /></Link>
      <form action={yol} className="flex items-center gap-2">
        {Object.entries(ekParam).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input type="date" name="tarih" defaultValue={tarih} max={bugunStr()} className="min-h-10 rounded-lg px-3 ring-1 ring-slate-300" />
        <button className={butonSinifi("ikincil")}>Git</button>
      </form>
      {tarih < bugunStr() && <Link href={url(gunEkle(tarih, 1))} className={butonSinifi("ikincil")} aria-label="Sonraki gün"><ChevronRight className="size-4" /></Link>}
      <span className="text-sm font-medium text-slate-700">{gun}</span>
      {tarih !== bugunStr() && <Link href={url(bugunStr())} className={butonSinifi("hayalet", true)}>Bugün</Link>}
    </div>
  );
}
