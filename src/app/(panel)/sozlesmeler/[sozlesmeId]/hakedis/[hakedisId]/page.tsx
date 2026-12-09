import Link from "next/link";
import { notFound } from "next/navigation";
import { FileSpreadsheet, Send } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar, yetkiVar } from "@/modules/yetki/guard";
import { hesapSecenekleri } from "../../../../finans/ortak";
import { hakedisKesintiEkle, hakedisKesintiSil, hakedisMiktarKaydet, hakedisOdendi, hakedisOnayaGonder, hakedisSil } from "@/modules/sozlesme/actions";
import { HAKEDIS_DURUM, SOZLESME_TIPI } from "@/modules/sozlesme/service";
import { KESINTI_AD } from "@/modules/sozlesme/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { OnayKarti } from "@/components/onay-karti";
import { SilButonu } from "@/components/sil-butonu";
import { YazdirButonu } from "@/components/yazdir-butonu";
import { Alan, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { BIRIM_ETIKET } from "@/lib/birim";
import { tarihTR } from "@/lib/etiket";
import { d, formatMiktar, formatPara } from "@/lib/para";

export const metadata = { title: "Hakediş" };

export default async function HakedisDetay({ params }: { params: Promise<{ sozlesmeId: string; hakedisId: string }> }) {
  const { sozlesmeId, hakedisId } = await params;
  const u = await oturumGerekli();
  const h = await prisma.hakedis.findFirst({
    where: { id: hakedisId, sozlesmeId },
    include: {
      sozlesme: { include: { cari: true, proje: { select: { id: true, ad: true } } } },
      kalemler: { include: { sozlesmeKalemi: true }, orderBy: { sozlesmeKalemi: { siraNo: "asc" } } },
      kesintiler: { orderBy: [{ elle: "asc" }, { tip: "asc" }] },
      taseronIscilikPuantajlari: { where: { deletedAt: null }, include: { meslek: true }, orderBy: { tarih: "asc" } },
      taseronKesintileri: { where: { deletedAt: null }, orderBy: { tarih: "asc" } },
      _count: { select: { yesilDefter: true } },
    },
  });
  // Muhasebe/finans proje ekibinde olmasa da tüm hakedişleri görür (ödeme yapar)
  const finansci = yetkiVar(u, "finans:goruntule");
  if (!h || !(projeYetkisiVar(u, h.sozlesme.projeId, "sozlesme:goruntule") || finansci)) notFound();
  const s = h.sozlesme;
  const pid = s.projeId;
  if (!projeYetkisiVar(u, pid, "fiyat:goruntule") && !finansci) notFound();
  const hazirla = projeYetkisiVar(u, pid, "hakedis:hazirla");
  const duzenle = hazirla && (h.durum === "TASLAK" || h.durum === "REDDEDILDI");
  const sonMu = (await prisma.hakedis.count({ where: { sozlesmeId, no: { gt: h.no } } })) === 0;
  const gelir = s.tip === "ISVEREN";
  const kalemToplam = h.kalemler.reduce((t, k) => t.add(k.buDonemTutar), d(0));
  const kdvMatrah = d(h.buDonemIsTutari).add(h.fiyatFarki);
  const hesaplar = h.durum === "ONAYLANDI" && yetkiVar(u, "finans:yonet") ? await hesapSecenekleri() : [];
  const kalemler = h.kalemler.filter((k) => !d(k.kumulatifMiktar).isZero() || duzenle);

  const icmal: [string, string, boolean?][] = [
    ["Kümülatif iş tutarı", formatPara(h.kumulatifIsTutari)],
    ["Önceki hakedişler toplamı", `− ${formatPara(h.oncekiIsTutari)}`],
    ["Bu dönem iş tutarı", formatPara(h.buDonemIsTutari), true],
    ...(d(h.ekIsTutari).isZero() ? [] : [[`  (içinde ek iş / adam-gün: ${formatPara(h.ekIsTutari)})`, ""] as [string, string]]),
    ...(d(h.fiyatFarki).isZero() ? [] : [["Fiyat farkı", `+ ${formatPara(h.fiyatFarki)}`] as [string, string]]),
    [`KDV (%${formatMiktar(s.kdvOrani)})`, `+ ${formatPara(h.kdvTutari)}`],
    ["Toplam (KDV dahil)", formatPara(kdvMatrah.add(h.kdvTutari)), true],
    ["Kesintiler toplamı", `− ${formatPara(h.toplamKesinti)}`],
    [gelir ? "Tahsil edilecek net tutar" : "Ödenecek net tutar", formatPara(h.odenecekNetTutar), true],
  ];

  return (
    <>
      <SayfaBasligi
        ust={<><Link href={`/projeler/${pid}/sozlesmeler`} className="hover:underline">{s.proje.ad}</Link> / <Link href={`/sozlesmeler/${s.id}`} className="font-mono hover:underline">{s.no}</Link></>}
        baslik={<span className="inline-flex flex-wrap items-center gap-2">{h.no}. Hakediş <Rozet renk={HAKEDIS_DURUM[h.durum].renk}>{HAKEDIS_DURUM[h.durum].ad}</Rozet></span>}
        aciklama={<>{s.cari.unvan} · {SOZLESME_TIPI[s.tip].ad} · dönem {tarihTR(h.donemBaslangic)} – {tarihTR(h.donemBitis)}{h.odemeTarihi && ` · ${gelir ? "tahsil" : "ödeme"} ${tarihTR(h.odemeTarihi)}`}</>}
        eylem={<div className="flex flex-wrap items-center gap-2 print:hidden">
          <a href={`/api/hakedis/${h.id}/excel`} className={butonSinifi("ikincil", true)}><FileSpreadsheet className="size-4" /> Excel</a>
          <YazdirButonu />
          {duzenle && sonMu && <SilButonu eylem={hakedisSil} id={h.id} onay={`${h.no}. hakediş silinsin mi? Bağlı metraj ve puantajlar serbest kalır.`} />}
        </div>}
      />

      {duzenle && (
        <Kart className="mb-5 print:hidden" govdeSinifi="flex flex-wrap items-center gap-3">
          <span className="text-sm">{h.durum === "REDDEDILDI" ? "Hakediş reddedildi; düzeltip yeniden gönderin." : "Hakediş taslak. Yeşil deftere girilen yeni metrajlar otomatik eklenir."}</span>
          <EylemFormu eylem={hakedisOnayaGonder}><input type="hidden" name="hakedisId" value={h.id} /><GonderButonu kucuk><Send className="size-4" /> Onaya gönder</GonderButonu></EylemFormu>
        </Kart>
      )}
      {h.durum === "ONAYLANDI" && (projeYetkisiVar(u, pid, "hakedis:onayla") || yetkiVar(u, "finans:yonet")) && (
        <Kart className="mb-5 print:hidden">
          <EylemFormu eylem={hakedisOdendi} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="hakedisId" value={h.id} />
            <Alan etiket={gelir ? "Tahsil tarihi" : "Ödeme tarihi"}><Girdi type="date" name="odemeTarihi" defaultValue={new Date().toISOString().slice(0, 10)} /></Alan>
            {hesaplar.length > 0 && <Alan etiket="Banka / kasa" ipucu={`${formatPara(h.odenecekNetTutar)} hareket olarak işlenir`}><Secim name="hesap"><option value="">— işleme (yalnız işaretle) —</option>{hesaplar.map((x) => <option key={x.deger} value={x.deger}>{x.ad}</option>)}</Secim></Alan>}
            <GonderButonu tur="ikincil">{gelir ? "Tahsil edildi" : "Ödendi"} olarak işaretle</GonderButonu>
          </EylemFormu>
        </Kart>
      )}
      <div className="print:hidden"><OnayKarti u={u} belgeTipi="HAKEDIS" belgeId={h.id} /></div>

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Kart baslik="Hakediş icmali" className="lg:col-span-1">
          <dl className="rakam space-y-1.5 text-sm">
            {icmal.map(([a, b, kalin]) => (
              <div key={a} className={`flex justify-between gap-3 ${kalin ? "border-t border-slate-100 pt-1.5 font-semibold" : ""} ${b === "" ? "text-xs text-slate-500" : ""}`}><dt>{a}</dt><dd className="whitespace-nowrap">{b}</dd></div>
            ))}
          </dl>
        </Kart>
        <Kart baslik="Kesintiler" className="lg:col-span-2" govdeSinifi="p-0 sm:p-0">
          {h.kesintiler.length === 0 ? <p className="p-4 text-sm text-slate-500">Kesinti yok.</p> : (
            <Tablo>
              <thead><tr><th>Kesinti</th><th>Açıklama</th><th className="text-right">Oran</th><th className="text-right">Tutar</th><th className="print:hidden" /></tr></thead>
              <tbody className="rakam">
                {h.kesintiler.map((k) => (
                  <tr key={k.id}>
                    <td>{KESINTI_AD[k.tip]}{k.elle && <Rozet>elle</Rozet>}</td><td className="text-slate-600">{k.aciklama ?? ""}</td>
                    <td className="text-right">{k.oran ? `%${formatMiktar(k.oran)}` : ""}</td><td className="text-right">{formatPara(k.tutar)}</td>
                    <td className="print:hidden">{duzenle && k.elle && <SilButonu eylem={hakedisKesintiSil} id={k.id} onay="Kesinti silinsin mi?" />}</td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
          {duzenle && (
            <div className="border-t border-slate-100 p-4 print:hidden">
              <EylemFormu eylem={hakedisKesintiEkle} sifirla className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="hakedisId" value={h.id} />
                <Alan etiket="Kesinti"><Secim name="tip" defaultValue="CEZA">{(["CEZA", "SGK", "DAMGA_VERGISI", "MALZEME_BEDELI", "DIGER"] as const).map((t) => <option key={t} value={t}>{KESINTI_AD[t]}</option>)}</Secim></Alan>
                <Alan etiket="Açıklama"><Girdi name="aciklama" /></Alan>
                <Alan etiket="Tutar (₺)"><SayiGirdi name="tutar" required /></Alan>
                <GonderButonu kucuk tur="ikincil">+ Kesinti</GonderButonu>
              </EylemFormu>
              <p className="mt-2 text-xs text-slate-500">Avans mahsubu, teminat, stopaj ve KDV tevkifatı sözleşme oranlarından otomatik hesaplanır.</p>
            </div>
          )}
        </Kart>
      </div>

      <Kart className="mb-5" baslik="İş kalemleri" aciklama={duzenle ? `Kümülatif miktar yeşil defterden gelir (${h._count.yesilDefter} metraj satırı bağlı). Gerekirse elle düzeltin.` : undefined} govdeSinifi="p-0 sm:p-0">
        <EylemFormu eylem={hakedisMiktarKaydet}>
          <input type="hidden" name="hakedisId" value={h.id} />
          <Tablo>
            <thead><tr><th>#</th><th>Tanım</th><th className="text-right">Sözleşme</th><th className="text-right">Önceki</th><th className="text-right">Bu dönem</th><th className="text-right">Kümülatif</th><th className="text-right">Birim fiyat</th><th className="text-right">Bu dönem tutar</th><th className="text-right">Kümülatif tutar</th></tr></thead>
            <tbody className="rakam">
              {kalemler.map((k) => (
                <tr key={k.id}>
                  <td className="text-xs text-slate-500">{k.sozlesmeKalemi.siraNo}</td>
                  <td>{k.sozlesmeKalemi.tanim}{k.elleDuzeltildi && <Rozet renk="sari">elle</Rozet>}</td>
                  <td className="whitespace-nowrap text-right text-slate-500">{formatMiktar(k.sozlesmeKalemi.miktar)} {BIRIM_ETIKET[k.sozlesmeKalemi.birim]}</td>
                  <td className="text-right">{formatMiktar(k.oncekiMiktar)}</td>
                  <td className="text-right font-medium">{formatMiktar(k.buDonemMiktar)}</td>
                  <td className="text-right">{duzenle ? <SayiGirdi name={`kum_${k.sozlesmeKalemiId}`} defaultValue={String(k.kumulatifMiktar)} className="w-28 text-right print:hidden" /> : formatMiktar(k.kumulatifMiktar)}</td>
                  <td className="text-right">{formatPara(k.birimFiyat)}</td>
                  <td className="text-right font-medium">{formatPara(k.buDonemTutar)}</td>
                  <td className="text-right">{formatPara(k.kumulatifTutar)}</td>
                </tr>
              ))}
              <tr className="font-semibold"><td colSpan={7}>Kalemler toplamı</td><td className="text-right">{formatPara(kalemToplam)}</td><td className="text-right">{formatPara(h.kalemler.reduce((t, k) => t.add(k.kumulatifTutar), d(0)))}</td></tr>
            </tbody>
          </Tablo>
          {duzenle && (
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4 print:hidden">
              <Alan etiket="Fiyat farkı (₺)" ipucu="Varsa, KDV hariç"><SayiGirdi name="fiyatFarki" defaultValue={String(h.fiyatFarki)} /></Alan>
              <Alan etiket="Not"><Girdi name="aciklama" defaultValue={h.aciklama ?? ""} /></Alan>
              <GonderButonu tur="ikincil">Kaydet ve yeniden hesapla</GonderButonu>
              <GonderButonu tur="hayalet" name="sifirla" value="1">Yeşil defterden yeniden al</GonderButonu>
            </div>
          )}
        </EylemFormu>
      </Kart>

      {(h.taseronIscilikPuantajlari.length > 0 || h.taseronKesintileri.length > 0) && (
        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Kart baslik={`Ek iş: adam-gün puantajı (${formatPara(h.ekIsTutari)})`} aciklama="Taşeron Puantajı sayfasından otomatik" govdeSinifi="p-0 sm:p-0">
            <Tablo>
              <thead><tr><th>Tarih</th><th>Ekip</th><th className="text-right">Kişi × gün</th><th className="text-right">Tutar</th></tr></thead>
              <tbody className="rakam">{h.taseronIscilikPuantajlari.map((p) => <tr key={p.id}><td>{tarihTR(p.tarih)}</td><td>{p.meslek?.ad ?? "—"}{p.mahal && <span className="text-xs text-slate-500"> · {p.mahal}</span>}</td><td className="text-right">{p.kisiSayisi} × {formatMiktar(p.gunDegeri)}</td><td className="text-right">{formatPara(p.tutar)}</td></tr>)}</tbody>
            </Tablo>
          </Kart>
          <Kart baslik="Taşeron kesintileri" aciklama="Yemek, konaklama, ceza vb. (sahadan)" govdeSinifi="p-0 sm:p-0">
            {h.taseronKesintileri.length === 0 ? <p className="p-4 text-sm text-slate-500">Yok.</p> : (
              <Tablo>
                <thead><tr><th>Tarih</th><th>Açıklama</th><th className="text-right">Tutar</th></tr></thead>
                <tbody className="rakam">{h.taseronKesintileri.map((k) => <tr key={k.id}><td>{tarihTR(k.tarih)}</td><td>{k.aciklama}</td><td className="text-right">{formatPara(k.tutar)}</td></tr>)}</tbody>
              </Tablo>
            )}
          </Kart>
        </div>
      )}
      {d(h.buDonemIsTutari).lt(0) && <Uyari tur="uyari">Bu dönem iş tutarı negatif: kümülatif miktarlar önceki hakedişin altına düşmüş olabilir.</Uyari>}
    </>
  );
}
