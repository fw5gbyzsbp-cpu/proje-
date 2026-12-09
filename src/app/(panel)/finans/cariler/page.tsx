import Link from "next/link";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { cariBakiyeleri } from "@/modules/finans/service";
import { Istatistik, Kart, Rozet, SayfaBasligi, Tablo } from "@/components/ui";
import { CARI_TIP } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { FinansSekmeleri, Tutar } from "../ortak";

export const metadata = { title: "Cari Bakiyeler" };

export default async function CariBakiyeleri() {
  await sayfaYetkisi("finans:goruntule");
  const liste = (await cariBakiyeleri()).sort((a, b) => Math.abs(Number(b.bakiye)) - Math.abs(Number(a.bakiye)));
  const alacak = liste.filter((c) => c.bakiye.gt(0)).reduce((t, c) => t.add(c.bakiye), d(0));
  const borc = liste.filter((c) => c.bakiye.lt(0)).reduce((t, c) => t.add(c.bakiye), d(0)).neg();
  return (
    <>
      <SayfaBasligi baslik="Cari Bakiyeler" aciklama="Faturalar, faturasız onaylı hakedişler, ödeme/tahsilatlar ve çek-senetlerden hesaplanır. (+) alacağımız, (−) borcumuz." />
      <FinansSekmeleri aktif="/finans/cariler" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Toplam alacağımız" deger={formatPara(alacak)} renk="yesil" />
        <Istatistik etiket="Toplam borcumuz" deger={formatPara(borc)} renk="kirmizi" />
      </div>
      <Kart govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Cari</th><th className="text-right">Borç</th><th className="text-right">Alacak</th><th className="text-right">Bakiye</th></tr></thead>
          <tbody className="rakam">
            {liste.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/finans/cariler/${c.id}`} className="font-medium text-marka-700 hover:underline">{c.unvan}</Link> {c.tipler.map((t) => <Rozet key={t}>{CARI_TIP[t]}</Rozet>)}</td>
                <td className="text-right">{formatPara(c.borc)}</td><td className="text-right">{formatPara(c.alacak)}</td>
                <td className="text-right font-semibold"><Tutar v={c.bakiye} renkli /></td>
              </tr>
            ))}
            {liste.length === 0 && <tr><td colSpan={4} className="text-sm text-slate-500">Henüz cari hareket yok.</td></tr>}
          </tbody>
        </Tablo>
      </Kart>
    </>
  );
}
