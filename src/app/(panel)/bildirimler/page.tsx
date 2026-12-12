import Link from "next/link";
import { AlertTriangle, BellRing, Info } from "lucide-react";
import { oturumGerekli } from "@/modules/yetki/guard";
import { bildirimler, type BildirimKategori } from "@/modules/bildirim/service";
import { BosDurum, Kart, Rozet, SayfaBasligi, clsx } from "@/components/ui";

export const metadata = { title: "Bildirimler" };
const KATEGORILER: BildirimKategori[] = ["Onay", "Rapor", "Finans", "İK", "Saha", "Depo", "Satış", "Lisans"];

export default async function Bildirimler({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const u = await oturumGerekli();
  const k = (await searchParams).k;
  const tum = await bildirimler(u);
  const liste = k ? tum.filter((b) => b.kategori === k) : tum;
  return (
    <>
      <SayfaBasligi baslik="Bildirimler" aciklama="Yetkilerinize göre dikkat gerektiren konular. Konu çözüldüğünde (ödeme yapıldı, belge yenilendi, rapor yazıldı) kendiliğinden kalkar." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/bildirimler" className={clsx("rounded-full px-3 py-1 text-sm ring-1", !k ? "bg-grafit-900 text-white ring-grafit-900" : "ring-slate-300 hover:bg-slate-50")}>Tümü ({tum.length})</Link>
        {KATEGORILER.map((x) => { const n = tum.filter((b) => b.kategori === x).length; return n ? (
          <Link key={x} href={`?k=${encodeURIComponent(x)}`} className={clsx("rounded-full px-3 py-1 text-sm ring-1", k === x ? "bg-grafit-900 text-white ring-grafit-900" : "ring-slate-300 hover:bg-slate-50")}>{x} ({n})</Link>
        ) : null; })}
      </div>
      <Kart govdeSinifi="p-0 sm:p-0">
        {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Her şey yolunda" aciklama="Dikkat gerektiren bir konu yok." /></div> : (
          <ul className="divide-y divide-slate-100">
            {liste.map((b) => (
              <li key={b.anahtar} data-bildirim={b.kategori}>
                <Link href={b.href} prefetch={b.href.startsWith("/raporlar/ac/") ? false : undefined} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                  {b.seviye === "kritik" ? <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" /> : b.seviye === "uyari" ? <BellRing className="mt-0.5 size-5 shrink-0 text-amber-600" /> : <Info className="mt-0.5 size-5 shrink-0 text-slate-400" />}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{b.baslik}</div>
                    {b.detay && <div className="text-xs text-slate-500">{b.detay}</div>}
                  </div>
                  <Rozet renk={b.seviye === "kritik" ? "kirmizi" : b.seviye === "uyari" ? "sari" : "gri"}>{b.kategori}</Rozet>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}
