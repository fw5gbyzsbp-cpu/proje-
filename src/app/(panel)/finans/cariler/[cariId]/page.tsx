import Link from "next/link";
import { notFound } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { cariEkstre } from "@/modules/finans/service";
import { YazdirButonu } from "@/components/yazdir-butonu";
import { Istatistik, Kart, SayfaBasligi, Tablo, butonSinifi } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";
import { FinansSekmeleri, Tutar } from "../../ortak";

export const metadata = { title: "Cari Ekstre" };

export default async function CariEkstresi({ params }: { params: Promise<{ cariId: string }> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const { cariId } = await params;
  const cari = await prisma.cari.findFirst({ where: { id: cariId, deletedAt: null } }).catch(() => null);
  if (!cari) notFound();
  const e = await cariEkstre(cari.id);
  const yonet = yetkiVar(u, "finans:yonet");
  return (
    <>
      <SayfaBasligi ust={<Link href="/finans/cariler" className="hover:underline">Cari bakiyeler</Link>} baslik={cari.unvan} aciklama={[cari.kod, cari.vergiNo && `VKN ${cari.vergiNo}`, cari.iban].filter(Boolean).join(" · ")}
        eylem={<div className="flex gap-2 print:hidden">
          <a href={`/api/finans/cari/${cari.id}/excel`} className={butonSinifi("ikincil", true)}><FileSpreadsheet className="size-4" /> Excel</a>
          <YazdirButonu />
          {yonet && <Link href={`/finans/hareketler?tip=${e.bakiye.lt(0) ? "ODEME" : "TAHSILAT"}&cariId=${cari.id}&tutar=${e.bakiye.abs().toFixed(2)}`} className={butonSinifi("birincil", true)}>{e.bakiye.lt(0) ? "Ödeme yap" : "Tahsilat gir"}</Link>}
        </div>} />
      <FinansSekmeleri aktif="/finans/cariler" />
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Istatistik etiket="Borç (cari borçlandı)" deger={formatPara(e.borc)} />
        <Istatistik etiket="Alacak (cari alacaklandı)" deger={formatPara(e.alacak)} />
        <Istatistik etiket={e.bakiye.lt(0) ? "Borcumuz" : "Alacağımız"} deger={formatPara(e.bakiye.abs())} renk={e.bakiye.lt(0) ? "kirmizi" : "yesil"} />
      </div>
      <Kart govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Tarih</th><th>İşlem</th><th>Açıklama</th><th className="text-right">Borç</th><th className="text-right">Alacak</th><th className="text-right">Bakiye</th></tr></thead>
          <tbody className="rakam">
            {e.satirlar.map((s, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap">{tarihTR(s.tarih)}</td><td>{s.tur}</td>
                <td className="text-slate-600">{s.bag ? <Link href={s.bag} className="hover:underline">{s.aciklama}</Link> : s.aciklama}</td>
                <td className="text-right">{s.borc.isZero() ? "" : formatPara(s.borc)}</td><td className="text-right">{s.alacak.isZero() ? "" : formatPara(s.alacak)}</td>
                <td className="text-right font-medium"><Tutar v={s.bakiye} renkli /></td>
              </tr>
            ))}
            {e.satirlar.length === 0 && <tr><td colSpan={6} className="text-sm text-slate-500">Hareket yok.</td></tr>}
          </tbody>
        </Tablo>
      </Kart>
    </>
  );
}
