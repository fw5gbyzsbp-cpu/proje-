import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, FileSpreadsheet, RefreshCw, Send, Trash2, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { teklifGonder, teklifSil, teklifSonuclandir } from "@/modules/teklif/actions";
import { TeklifFormu } from "@/modules/teklif/TeklifFormu";
import { teklifSecenekleri } from "@/modules/teklif/veri";
import { karMarji } from "@/modules/teklif/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Istatistik, Kart, MetinAlani, Rozet, SayfaBasligi, Tablo, Uyari, butonSinifi, clsx } from "@/components/ui";
import { BIRIM_ETIKET } from "@/lib/birim";
import { TEKLIF_DURUM, tarihTR } from "@/lib/etiket";
import { d, formatMiktar, formatPara, formatYuzde } from "@/lib/para";

export default async function TeklifDetay({ params }: { params: Promise<{ projeId: string; teklifId: string }> }) {
  const { projeId, teklifId } = await params;
  const { u, proje } = await projeSayfasi(projeId, "teklif:goruntule");
  const t = await prisma.projeTeklifi.findFirst({
    where: { id: teklifId, projeId },
    include: { kalemler: { orderBy: { siraNo: "asc" } }, dolayliPlan: true, oncekiTeklif: true, sonrakiTeklif: true, revizyonlar: { include: { revizyon: { include: { kesif: true } } } } },
  });
  if (!t) notFound();
  const yonet = projeYetkisiVar(u, projeId, "teklif:yonet");
  const sonuclandir = projeYetkisiVar(u, projeId, "teklif:sonuclandir");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const ayar = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const secenek = yonet && t.durum === "TASLAK" ? await teklifSecenekleri(projeId) : null;
  const toplamMaliyet = d(t.dogrudanMaliyet).add(t.dolayliMaliyet).add(t.riskTutari);
  const marj = karMarji(d(t.karTutari), d(t.teklifBedeli));
  // Birim fiyatlar kuruşa yuvarlandığı için cetvel toplamı hedeften birkaç lira sapabilir; şeffaf gösterilir
  const hedefBedel = toplamMaliyet.add(toplamMaliyet.mul(t.karOrani).div(100).toDecimalPlaces(2)).sub(t.indirimTutari);
  const yuvarlama = d(t.teklifBedeli).sub(hedefBedel);

  return (
    <>
      <SayfaBasligi
        ust={<><Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link> / <Link href={`/projeler/${projeId}/teklifler`} className="hover:underline">Teklifler</Link></>}
        baslik={<span className="inline-flex flex-wrap items-center gap-3">Teklif-{t.teklifNo} <Rozet renk={TEKLIF_DURUM[t.durum].renk}>{TEKLIF_DURUM[t.durum].ad}</Rozet></span>}
        aciklama={<>Tarih {tarihTR(t.tarih)} · geçerlilik {tarihTR(t.gecerlilikTarihi)}{t.gonderimTarihi && ` · gönderim ${tarihTR(t.gonderimTarihi)}`}{t.sonucTarihi && ` · sonuç ${tarihTR(t.sonucTarihi)}`}</>}
        eylem={fiyat && (
          <>
            <a href={`/api/teklif/${t.id}/excel`} className={butonSinifi("ikincil")}><FileSpreadsheet className="size-4" /> İşveren Excel</a>
            {yonet && <a href={`/api/teklif/${t.id}/excel?ic=1`} className={butonSinifi("ikincil")}><FileSpreadsheet className="size-4 text-red-600" /> İç maliyet analizi</a>}
          </>
        )}
      />

      {(t.oncekiTeklif || t.sonrakiTeklif || t.isverenGeriBildirim) && (
        <div className="mb-4 space-y-2">
          {t.oncekiTeklif && <Uyari>Bu teklif, <Link className="font-medium underline" href={`/projeler/${projeId}/teklifler/${t.oncekiTeklif.id}`}>Teklif-{t.oncekiTeklif.teklifNo}</Link> için istenen fiyat revizyonudur: “{t.oncekiTeklif.isverenGeriBildirim}”</Uyari>}
          {t.sonrakiTeklif && <Uyari tur="uyari">Bu teklif için fiyat revizyonu yapıldı → <Link className="font-medium underline" href={`/projeler/${projeId}/teklifler/${t.sonrakiTeklif.id}`}>Teklif-{t.sonrakiTeklif.teklifNo}</Link></Uyari>}
          {t.isverenGeriBildirim && !t.sonrakiTeklif && <Uyari tur={t.durum === "RED" ? "hata" : "basari"}>İşveren geri bildirimi: {t.isverenGeriBildirim}</Uyari>}
        </div>
      )}

      {fiyat && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Istatistik etiket="Doğrudan maliyet" deger={formatPara(t.dogrudanMaliyet)} alt={t.revizyonlar.map((r) => `${r.revizyon.kesif.ad} Rev-${r.revizyon.revizyonNo}`).join(", ")} />
          <Istatistik etiket="Dolaylı maliyet" deger={formatPara(t.dolayliMaliyet)} alt={t.dolayliPlan ? `Plan-${t.dolayliPlan.revizyonNo}` : "plan yok"} />
          <Istatistik etiket={`Risk payı (%${formatMiktar(t.riskOrani)})`} deger={formatPara(t.riskTutari)} />
          <Istatistik etiket="Toplam maliyet" deger={formatPara(toplamMaliyet)} />
          <Istatistik etiket={`Kâr (hedef %${formatMiktar(t.karOrani)})`} deger={formatPara(t.karTutari)} alt={`satış üzerinden marj ${formatYuzde(marj)}${Number(t.indirimTutari) ? ` · indirim ${formatPara(t.indirimTutari)}` : ""}${yuvarlama.isZero() ? "" : ` · birim fiyat yuvarlaması ${yuvarlama.isPos() ? "+" : ""}${formatPara(yuvarlama)} (kâra yansıdı)`}`} renk={d(t.karTutari).isNeg() ? "kirmizi" : "yesil"} />
          <Istatistik etiket="Teklif bedeli (KDV hariç)" deger={formatPara(t.teklifBedeli)} alt={`KDV dahil ${formatPara(d(t.teklifBedeli).add(t.kdvTutari))}`} />
        </div>
      )}

      {t.durum === "TASLAK" && (yonet || sonuclandir) && (
        <div className="mb-2"><Uyari>Teklif taslak. İşverene gönderdikten sonra <b>“İşverene gönderildi”</b>ye basın; <b>Kabul / Fiyat revizyonu / Red</b> düğmeleri o zaman açılır.</Uyari></div>
      )}
      {t.durum === "TASLAK" && (yonet || sonuclandir) && (
        <Kart className="mb-5" govdeSinifi="flex flex-wrap items-start gap-3">
          {sonuclandir && (
            <EylemFormu eylem={teklifGonder} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="teklifId" value={t.id} />
              <Alan etiket="Gönderim tarihi"><Girdi type="date" name="gonderimTarihi" defaultValue={new Date().toISOString().slice(0, 10)} /></Alan>
              <GonderButonu><Send className="size-4" /> İşverene gönderildi</GonderButonu>
            </EylemFormu>
          )}
          {yonet && secenek && (
            <Acilir className="flex-1" ozet={<span className={butonSinifi("ikincil")}><RefreshCw className="size-4" /> Parametreleri düzenle / yeniden hesapla</span>}>
              <TeklifFormu projeId={projeId} teklif={t} kesifler={secenek.kesifler} planlar={secenek.planlar} seciliRevizyonlar={t.revizyonlar.map((r) => r.revizyonId)} varsayilanKdv={String(ayar?.varsayilanKdv ?? 20)} />
            </Acilir>
          )}
          {yonet && (
            <EylemFormu eylem={teklifSil} onay={`Teklif-${t.teklifNo} silinsin mi?`} className="ml-auto">
              <input type="hidden" name="teklifId" value={t.id} />
              <GonderButonu tur="hayalet"><Trash2 className="size-4 text-red-600" /> Sil</GonderButonu>
            </EylemFormu>
          )}
        </Kart>
      )}

      {t.durum === "GONDERILDI" && sonuclandir && (
        <Kart className="mb-5" baslik="İşverenin yanıtı" aciklama="Kabul → sözleşme süreci başlar · Fiyat revizyonu → yeni teklif numarası açılır · Red → proje iptal arşivine taşınır">
          <EylemFormu eylem={teklifSonuclandir} className="space-y-3">
            <input type="hidden" name="teklifId" value={t.id} />
            <Alan etiket="İşveren geri bildirimi" ipucu="Red nedeni veya revizyon talebi (ör. “Toplam bedelde %5 indirim talep edildi”)"><MetinAlani name="geriBildirim" /></Alan>
            <div className="flex flex-wrap gap-2">
              <GonderButonu name="sonuc" value="KABUL"><CheckCircle2 className="size-4" /> Kabul edildi</GonderButonu>
              <GonderButonu name="sonuc" value="REVIZE" tur="ikincil"><RefreshCw className="size-4" /> Fiyat revizyonu istendi</GonderButonu>
              <GonderButonu name="sonuc" value="RED" tur="tehlike"><XCircle className="size-4" /> Reddedildi</GonderButonu>
            </div>
          </EylemFormu>
        </Kart>
      )}

      <Kart baslik="Birim fiyat cetveli" aciklama="İşverene gidecek birim fiyatlar · KDV hariç" govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead>
            <tr><th>No</th><th>Poz No</th><th className="min-w-56">İş kalemi</th><th>Birim</th><th className="text-right">Miktar</th>
              {fiyat && <><th className="text-right">Maliyet B.F.</th><th className="text-right">Teklif B.F.</th><th className="text-right">Tutar</th></>}</tr>
          </thead>
          <tbody className="rakam">
            {t.kalemler.map((k) => (
              <tr key={k.id} className={clsx(k.grup && "bg-slate-50 font-semibold")}>
                <td className="text-xs text-slate-500">{k.numara}</td>
                <td className="whitespace-nowrap font-mono text-xs">{k.pozNo ?? ""}</td>
                <td style={{ paddingLeft: `${0.75 + k.derinlik * 1.25}rem` }}>{k.tanim}</td>
                <td>{k.grup ? "" : BIRIM_ETIKET[k.birim]}</td>
                <td className="text-right">{k.grup ? "" : formatMiktar(k.miktar)}</td>
                {fiyat && <>
                  <td className="text-right text-slate-500">{k.grup ? "" : formatPara(k.maliyetBirimFiyat)}</td>
                  <td className="text-right">{k.grup ? "" : formatPara(k.teklifBirimFiyat)}</td>
                  <td className="text-right">{formatPara(k.tutar)}</td>
                </>}
              </tr>
            ))}
          </tbody>
          {fiyat && (
            <tfoot className="rakam">
              <tr><td colSpan={7}>Teklif bedeli (KDV hariç)</td><td className="text-right">{formatPara(t.teklifBedeli)}</td></tr>
              <tr className="font-normal"><td colSpan={7}>KDV (%{formatMiktar(t.kdvOrani)})</td><td className="text-right">{formatPara(t.kdvTutari)}</td></tr>
              <tr><td colSpan={7}>Genel toplam</td><td className="text-right">{formatPara(d(t.teklifBedeli).add(t.kdvTutari))}</td></tr>
            </tfoot>
          )}
        </Tablo>
      </Kart>
    </>
  );
}
