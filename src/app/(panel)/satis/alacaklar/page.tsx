import Link from "next/link";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { TAKSIT_DURUM, TAKSIT_TURU, alacaklar, satisProjeleri } from "@/modules/satis/service";
import { Alan, BosDurum, Istatistik, butonSinifi, Kart, Rozet, SayfaBasligi, Secim, Tablo } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { SatisSekmeleri } from "../ortak";

export const metadata = { title: "Alacaklar" };
const AY = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export default async function Alacaklar({ searchParams }: { searchParams: Promise<{ proje?: string }> }) {
  const sp = await searchParams;
  const u = await sayfaYetkisi("satis:goruntule");
  const projeler = await satisProjeleri(u);
  const secili = projeler.find((p) => p.id === sp.proje);
  const bugun = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const liste = await alacaklar(secili ? [secili.id] : projeler.map((p) => p.id), bugun);
  const geciken = liste.filter((t) => t.durum === "GECIKTI");
  const otuz = new Date(bugun.getTime() + 30 * 86400000);
  const yaklasan = liste.filter((t) => t.durum !== "GECIKTI" && t.vadeTarihi <= otuz);
  const top = (l: typeof liste) => l.reduce((s, t) => s.add(t.kalan), d(0));

  // Önümüzdeki 12 ay beklenen tahsilat
  const aylar = Array.from({ length: 12 }, (_, i) => { const t = new Date(Date.UTC(bugun.getUTCFullYear(), bugun.getUTCMonth() + i, 1)); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), tutar: d(0) }; });
  for (const t of liste) {
    if (t.durum === "GECIKTI") { aylar[0].tutar = aylar[0].tutar.add(t.kalan); continue; }
    const a = aylar.find((x) => x.y === t.vadeTarihi.getUTCFullYear() && x.m === t.vadeTarihi.getUTCMonth());
    if (a) a.tutar = a.tutar.add(t.kalan);
  }
  const enBuyuk = Math.max(1, ...aylar.map((a) => Number(a.tutar)));

  const Satirlar = ({ l }: { l: typeof liste }) => (
    <Tablo>
      <thead><tr><th>Vade</th><th>Bölüm</th><th>Alıcı</th><th>Tür</th><th className="text-right">Kalan</th><th>Durum</th></tr></thead>
      <tbody className="rakam">
        {l.map((t) => (
          <tr key={t.id} data-alacak={t.durum}>
            <td className="whitespace-nowrap">{tarihTR(t.vadeTarihi)}</td>
            <td className="whitespace-nowrap"><Link href={`/satis/${t.satis.id}`} className="text-marka-700 hover:underline">{t.satis.bolum.kod}</Link>{!secili && <div className="text-xs text-slate-500">{t.satis.bolum.proje.ad}</div>}</td>
            <td>{t.satis.cari.unvan}{t.satis.cari.telefon && <div className="text-xs"><a href={`tel:${t.satis.cari.telefon}`} className="text-slate-500 hover:underline">{t.satis.cari.telefon}</a></div>}</td>
            <td className="whitespace-nowrap">{TAKSIT_TURU[t.tur]}</td>
            <td className="text-right">{formatPara(t.kalan)}</td>
            <td><Rozet renk={TAKSIT_DURUM[t.durum].renk}>{TAKSIT_DURUM[t.durum].ad}</Rozet></td>
          </tr>
        ))}
      </tbody>
    </Tablo>
  );

  return (
    <>
      <SayfaBasligi baslik="Satış" aciklama="Alıcılardan beklenen ödemeler." />
      <SatisSekmeleri aktif="/satis/alacaklar" proje={secili?.id} />
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <Alan etiket="Proje"><Secim name="proje" defaultValue={secili?.id ?? ""} className="w-auto"><option value="">Tüm projeler</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.kod} · {p.ad}</option>)}</Secim></Alan>
        <button className={butonSinifi("ikincil")}>Göster</button>
      </form>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        <Istatistik etiket="Toplam kalan alacak" deger={formatPara(top(liste))} alt={`${liste.length} taksit`} />
        <Istatistik etiket="Vadesi geçmiş" deger={<span data-toplam-geciken>{formatPara(top(geciken))}</span>} alt={`${geciken.length} taksit`} renk={geciken.length ? "kirmizi" : undefined} />
        <Istatistik etiket="Önümüzdeki 30 gün" deger={formatPara(top(yaklasan))} alt={`${yaklasan.length} taksit`} />
      </div>

      {liste.length === 0 ? <BosDurum baslik="Bekleyen alacak yok" aciklama="Satış yapılınca ödeme planındaki taksitler burada görünür." /> : (
        <div className="space-y-5">
          <Kart baslik="Aylık beklenen tahsilat" aciklama="Vadesi geçmişler bu aya eklendi.">
            <div className="flex h-40 items-end gap-1.5">
              {aylar.map((a, i) => (
                <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${AY[a.m]} ${a.y}: ${formatPara(a.tutar)}`}>
                  <div className="w-full rounded-t bg-marka-500" style={{ height: `${(Number(a.tutar) / enBuyuk) * 100}%`, minHeight: a.tutar.gt(0) ? 2 : 0 }} />
                  <div className="text-[10px] text-slate-500">{AY[a.m]}</div>
                </div>
              ))}
            </div>
          </Kart>
          {geciken.length > 0 && <Kart baslik="Vadesi geçmiş taksitler" govdeSinifi="p-0 sm:p-0"><Satirlar l={geciken} /></Kart>}
          <Kart baslik="Yaklaşan taksitler" aciklama={`Vade sırasıyla${liste.length - geciken.length > 30 ? " · ilk 30" : ""}`} govdeSinifi="p-0 sm:p-0"><Satirlar l={liste.filter((t) => t.durum !== "GECIKTI").slice(0, 30)} /></Kart>
        </div>
      )}
    </>
  );
}
