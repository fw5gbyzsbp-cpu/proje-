import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { parametreOku } from "@/modules/bordro/service";
import { bordroHesaplaKaydet, bordroOnay, parametreKaydet } from "@/modules/bordro/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { IkSekmeleri } from "../ortak";

export const metadata = { title: "Bordro" };
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const sayiS = (x: number | string) => String(x).replace(".", ",");

export default async function BordroSayfasi({ searchParams }: { searchParams: Promise<{ donem?: string }> }) {
  await sayfaYetkisi("bordro:yonet");
  const sp = await searchParams;
  const bugun = new Date();
  const [yil, ay] = /^\d{4}-\d{2}$/.test(sp.donem ?? "") ? sp.donem!.split("-").map(Number) : [bugun.getUTCFullYear(), bugun.getUTCMonth() + 1];
  const donem = `${yil}-${String(ay).padStart(2, "0")}`;
  const [bordro, liste, par] = await Promise.all([
    prisma.bordro.findUnique({ where: { yil_ay: { yil, ay } }, include: { satirlar: { include: { personel: { select: { id: true, adSoyad: true, tcKimlikNo: true, ucretTipi: true } } } } } }),
    prisma.bordro.findMany({ orderBy: [{ yil: "desc" }, { ay: "desc" }], take: 12, include: { _count: { select: { satirlar: true } } } }),
    parametreOku(yil),
  ]);
  const satirlar = [...(bordro?.satirlar ?? [])].sort((a, b) => a.personel.adSoyad.localeCompare(b.personel.adSoyad, "tr"));
  const top = (k: "brut" | "net" | "sgkIsci" | "issizlikIsci" | "gelirVergisi" | "damga" | "sgkIsveren" | "issizlikIsveren" | "maliyet") => satirlar.reduce((s, r) => s.add(r[k]), d(0));
  const kesinti = top("sgkIsci").add(top("issizlikIsci")).add(top("gelirVergisi")).add(top("damga"));
  const p = par.param;
  const ayEski = par.kaynakYil !== yil;

  return (
    <>
      <SayfaBasligi baslik="Bordro" aciklama="Puantaj ve aylık ücretlerden brüt–net bordro taslağı. Muhasebeciniz kontrol ettikten sonra onaylayın." />
      <IkSekmeleri aktif="/ik/bordro" />
      <div className="mb-5"><Uyari>Bu hesap taslaktır: asgari ücret istisnası, SGK tavanı ve dilimler aşağıdaki parametrelere göre hesaplanır. 5 puan dışındaki teşvikler, engelli indirimi, icra ve avans kesintileri dahil değildir. Resmî bordroyu muhasebe programınızda düzenleyin.</Uyari></div>

      <Kart className="mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <form className="flex flex-wrap items-end gap-3">
            <Alan etiket="Dönem"><Girdi type="month" name="donem" defaultValue={donem} /></Alan>
            <button className={butonSinifi("ikincil")}>Göster</button>
          </form>
          {bordro?.durum !== "ONAYLANDI" && (
            <EylemFormu eylem={bordroHesaplaKaydet} onay={bordro ? "Bordro puantajdan yeniden hesaplanacak. Devam?" : undefined}>
              <input type="hidden" name="yil" value={yil} /><input type="hidden" name="ay" value={ay} />
              <GonderButonu>{bordro ? "Yeniden hesapla" : "Bordroyu hesapla"}</GonderButonu>
            </EylemFormu>
          )}
          {bordro && (
            <EylemFormu eylem={bordroOnay} onay={bordro.durum === "TASLAK" ? `${AYLAR[ay - 1]} ${yil} bordrosu onaylansın mı? Onaydan sonra yeniden hesaplanamaz.` : "Onay kaldırılsın mı?"}>
              <input type="hidden" name="yil" value={yil} /><input type="hidden" name="ay" value={ay} />
              <GonderButonu tur={bordro.durum === "TASLAK" ? "ikincil" : "tehlike"}>{bordro.durum === "TASLAK" ? "Onayla" : "Onayı kaldır"}</GonderButonu>
            </EylemFormu>
          )}
          {bordro && <a href={`/api/bordro/excel?donem=${donem}`} className={butonSinifi("ikincil")} data-bordro-excel>Excel indir</a>}
        </div>
        {ayEski && <p className="mt-3 text-sm text-amber-700">{yil} parametreleri girilmemiş; {par.kaynakYil ?? "2025 varsayılan"} değerleri kullanılıyor. Aşağıdan güncelleyin.</p>}
      </Kart>

      {!bordro ? <Kart className="mb-5"><BosDurum baslik={`${AYLAR[ay - 1]} ${yil} bordrosu hesaplanmadı`} aciklama="Puantaj girildikten sonra 'Bordroyu hesapla'ya basın. Taşeron işçileri bordroya girmez." /></Kart> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
            <Istatistik etiket="Personel" deger={<span data-personel={satirlar.length}>{satirlar.length}</span>} alt={bordro.durum === "ONAYLANDI" ? `Onaylandı · ${tarihTR(bordro.onayTarihi)}` : "Taslak"} />
            <Istatistik etiket="Toplam net (ele geçen)" deger={<span data-net={top("net").toFixed(2)}>{formatPara(top("net"))}</span>} />
            <Istatistik etiket="Brüt / kesintiler" deger={formatPara(top("brut"))} alt={`Kesinti ${formatPara(kesinti)}`} />
            <Istatistik etiket="İşveren maliyeti" deger={<span data-maliyet={top("maliyet").toFixed(2)}>{formatPara(top("maliyet"))}</span>} alt={`SGK + işsizlik işveren ${formatPara(top("sgkIsveren").add(top("issizlikIsveren")))}`} />
          </div>
          <Kart className="mb-5" baslik={<span className="inline-flex items-center gap-2">{AYLAR[ay - 1]} {yil}<Rozet renk={bordro.durum === "ONAYLANDI" ? "yesil" : "sari"}>{bordro.durum === "ONAYLANDI" ? "Onaylandı" : "Taslak"}</Rozet></span>} govdeSinifi="p-0 sm:p-0">
            <Tablo>
              <thead><tr><th>Personel</th><th className="text-right">Gün</th><th className="text-right">{par.ucretlerNet ? "Net ücret (puantaj)" : "Brüt (puantaj)"}</th><th className="text-right">Brüt</th><th className="text-right">SGK+İşsizlik</th><th className="text-right">Gelir V.</th><th className="text-right">Damga</th><th className="text-right">Net</th><th className="text-right">İşveren maliyeti</th></tr></thead>
              <tbody className="rakam">
                {satirlar.map((s) => (
                  <tr key={s.id} data-bordro-satiri>
                    <td><Link href={`/personel/${s.personel.id}`} className="text-marka-700 hover:underline">{s.personel.adSoyad}</Link><div className="text-xs text-slate-500">{s.personel.ucretTipi === "AYLIK" ? "Aylık" : "Puantaj"}</div></td>
                    <td className="text-right">{Number(s.gun).toLocaleString("tr-TR")}</td><td className="text-right">{formatPara(s.kaynakTutar)}</td><td className="text-right">{formatPara(s.brut)}</td>
                    <td className="text-right">{formatPara(d(s.sgkIsci).add(s.issizlikIsci))}</td>
                    <td className="text-right" title={`İstisna ${formatPara(s.gvIstisna)} · kümülatif matrah ${formatPara(s.kumulatifMatrah)}`}>{formatPara(s.gelirVergisi)}</td>
                    <td className="text-right" title={`İstisna ${formatPara(s.damgaIstisna)}`}>{formatPara(s.damga)}</td>
                    <td className="text-right font-semibold">{formatPara(s.net)}</td><td className="text-right">{formatPara(s.maliyet)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>Toplam</td><td /><td /><td className="text-right">{formatPara(top("brut"))}</td><td className="text-right">{formatPara(top("sgkIsci").add(top("issizlikIsci")))}</td><td className="text-right">{formatPara(top("gelirVergisi"))}</td><td className="text-right">{formatPara(top("damga"))}</td><td className="text-right">{formatPara(top("net"))}</td><td className="text-right">{formatPara(top("maliyet"))}</td></tr></tfoot>
            </Tablo>
          </Kart>
        </>
      )}

      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Kart baslik="Son bordrolar" govdeSinifi="p-0 sm:p-0">
          {liste.length === 0 ? <p className="p-4 text-sm text-slate-500">Henüz bordro yok.</p> : (
            <Tablo>
              <thead><tr><th>Dönem</th><th className="text-right">Personel</th><th>Durum</th></tr></thead>
              <tbody>{liste.map((b) => <tr key={b.id}><td><Link href={`?donem=${b.yil}-${String(b.ay).padStart(2, "0")}`} className="text-marka-700 hover:underline">{AYLAR[b.ay - 1]} {b.yil}</Link></td><td className="text-right">{b._count.satirlar}</td><td><Rozet renk={b.durum === "ONAYLANDI" ? "yesil" : "sari"}>{b.durum === "ONAYLANDI" ? "Onaylandı" : "Taslak"}</Rozet></td></tr>)}</tbody>
            </Tablo>
          )}
        </Kart>
        <Kart baslik={`${yil} parametreleri`} aciklama="Her yıl başında asgari ücret ve vergi dilimlerini güncelleyin.">
          <Acilir acik={ayEski} ozet={<span className={butonSinifi("ikincil", true)}>Parametreleri düzenle</span>}>
            <EylemFormu eylem={parametreKaydet} className="mt-3 space-y-3">
              <input type="hidden" name="yil" value={yil} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*]:min-w-0">
                <Alan etiket="Asgari ücret (brüt) ₺"><SayiGirdi name="asgariBrut" defaultValue={sayiS(p.asgariBrut)} required /></Alan>
                <Alan etiket="SGK tavanı (asgari × kat)"><SayiGirdi name="sgkTavanKatsayi" defaultValue={sayiS(p.sgkTavanKatsayi)} /></Alan>
                <Alan etiket="Damga vergisi %"><SayiGirdi name="damga" defaultValue={sayiS(p.damga)} /></Alan>
                <Alan etiket="SGK işçi %"><SayiGirdi name="sgkIsci" defaultValue={sayiS(p.sgkIsci)} /></Alan>
                <Alan etiket="İşsizlik işçi %"><SayiGirdi name="issizlikIsci" defaultValue={sayiS(p.issizlikIsci)} /></Alan>
                <Alan etiket="SGK işveren %"><SayiGirdi name="sgkIsveren" defaultValue={sayiS(p.sgkIsveren)} /></Alan>
                <Alan etiket="Teşvik indirimi (puan)"><SayiGirdi name="tesvikPuan" defaultValue={sayiS(p.tesvikPuan)} /></Alan>
                <Alan etiket="İşsizlik işveren %"><SayiGirdi name="issizlikIsveren" defaultValue={sayiS(p.issizlikIsveren)} /></Alan>
              </div>
              <div>
                <div className="mb-1 text-sm font-medium">Gelir vergisi dilimleri (ücret)</div>
                <div className="space-y-2">
                  {Array.from({ length: 6 }, (_, i) => p.dilimler[i] ?? null).map((x, i) => (
                    <div key={i} className="grid grid-cols-2 gap-2">
                      <Girdi name={`dilimUst${i}`} defaultValue={x?.ust ? x.ust.toLocaleString("tr-TR") : ""} placeholder={i === p.dilimler.length - 1 ? "üst sınır yok (son dilim)" : "üst sınır ₺"} inputMode="decimal" />
                      <Girdi name={`dilimOran${i}`} defaultValue={x ? String(x.oran) : ""} placeholder="oran %" inputMode="decimal" />
                    </div>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="ucretlerNet" defaultChecked={par.ucretlerNet} /> Puantaj yevmiyeleri ve aylık ücretler <b>net</b> (işaretsizse brüt)</label>
              <GonderButonu kucuk>Kaydet</GonderButonu>
            </EylemFormu>
          </Acilir>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-slate-600">
            <dt>Asgari ücret</dt><dd>{formatPara(p.asgariBrut)} brüt</dd>
            <dt>Ücretler</dt><dd>{par.ucretlerNet ? "net girilmiş" : "brüt girilmiş"}</dd>
            <dt>Dilimler</dt><dd>{p.dilimler.map((x) => `%${x.oran}${x.ust ? ` ≤ ${x.ust.toLocaleString("tr-TR")}` : ""}`).join(" · ")}</dd>
          </dl>
        </Kart>
      </div>
    </>
  );
}
