import Link from "next/link";
import { notFound } from "next/navigation";
import { Send } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import {
  avansEkle, avansSil, hakedisOlustur, imalattanAktar, sozlesmeGuncelle, sozlesmeKalemEkle, sozlesmeKalemSil, sozlesmeOnayaGonder, sozlesmeSil,
  yesilDefterEkle, yesilDefterSil, zeyilnameEkle,
} from "@/modules/sozlesme/actions";
import { avansBakiyesi, HAKEDIS_DURUM, metrajToplamlari, SOZLESME_TIPI, sozlesmeOzetleri } from "@/modules/sozlesme/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { OnayKarti } from "@/components/onay-karti";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { BIRIM_ETIKET, BIRIMLER } from "@/lib/birim";
import { BELGE_DURUM, tarihInput, tarihTR } from "@/lib/etiket";
import { d, formatMiktar, formatPara } from "@/lib/para";

export const metadata = { title: "Sözleşme" };

const gunEkle = (t: Date, g: number) => new Date(t.getTime() + g * 86_400_000);

export default async function SozlesmeDetay({ params }: { params: Promise<{ sozlesmeId: string }> }) {
  const { sozlesmeId } = await params;
  const u = await oturumGerekli();
  const s = await prisma.sozlesme.findFirst({
    where: { id: sozlesmeId, deletedAt: null },
    include: {
      proje: { select: { id: true, ad: true } }, cari: true,
      kalemler: { orderBy: { siraNo: "asc" }, include: { zeyilname: { select: { no: true } } } },
      zeyilnameler: { orderBy: { no: "asc" } }, avanslar: { orderBy: { tarih: "asc" } },
      hakedisler: { orderBy: { no: "asc" } },
    },
  });
  if (!s || !projeYetkisiVar(u, s.projeId, "sozlesme:goruntule")) notFound();
  const pid = s.projeId;
  const yonet = projeYetkisiVar(u, pid, "sozlesme:yonet");
  const hazirla = projeYetkisiVar(u, pid, "hakedis:hazirla");
  const fiyat = projeYetkisiVar(u, pid, "fiyat:goruntule");
  const taslak = s.durum === "TASLAK" || s.durum === "REDDEDILDI";
  const onayli = s.durum === "ONAYLANDI";

  const [ozetMap, metraj, bakiye, defter, imalatBekleyen] = await Promise.all([
    sozlesmeOzetleri([s.id]), metrajToplamlari(prisma, s.id), avansBakiyesi(prisma, s.id),
    prisma.yesilDefterKaydi.findMany({ where: { sozlesmeKalemi: { sozlesmeId: s.id } }, include: { sozlesmeKalemi: { select: { tanim: true, birim: true, siraNo: true } }, hakedis: { select: { no: true, durum: true } } }, orderBy: [{ tarih: "desc" }, { createdAt: "desc" }], take: 100 }),
    prisma.imalatKaydi.count({ where: { deletedAt: null, sozlesmeKalemi: { sozlesmeId: s.id }, yesilDefterKayitlari: { none: {} } } }),
  ]);
  const ozet = ozetMap.get(s.id)!;
  const guncelBedel = d(s.sozlesmeBedeli).add(ozet.zeyilFark);
  const sonH = s.hakedisler.at(-1);
  const acikH = s.hakedisler.find((h) => ["TASLAK", "ONAYDA", "REDDEDILDI"].includes(h.durum));
  const yeniBas = sonH ? gunEkle(sonH.donemBitis, 1) : s.baslangic ?? s.imzaTarihi ?? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const bugun = new Date().toISOString().slice(0, 10);
  const gelir = s.tip === "ISVEREN";

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/sozlesmeler" className="hover:underline">Sözleşmeler</Link> / <Link href={`/projeler/${pid}/sozlesmeler`} className="hover:underline">{s.proje.ad}</Link></>}
        baslik={<span className="inline-flex flex-wrap items-center gap-2"><span className="font-mono">{s.no}</span><Rozet renk={gelir ? "yesil" : "mavi"}>{SOZLESME_TIPI[s.tip].ad}</Rozet><Rozet renk={BELGE_DURUM[s.durum].renk}>{BELGE_DURUM[s.durum].ad}</Rozet></span>}
        aciklama={<>{s.cari.unvan} · {s.konu}{s.imzaTarihi && ` · imza ${tarihTR(s.imzaTarihi)}`}{s.bitis && ` · bitiş ${tarihTR(s.bitis)}`}</>}
        eylem={yonet && s.hakedisler.length === 0 && <SilButonu eylem={sozlesmeSil} id={s.id} onay={`${s.no} silinsin mi?`} />}
      />

      {taslak && yonet && (
        <Kart className="mb-5" govdeSinifi="flex flex-wrap items-center gap-3">
          <span className="text-sm">{s.durum === "TASLAK" ? "Sözleşme taslak. Kalemleri ve oranları kontrol edip onaya gönderin; onaydan sonra yeşil defter ve hakediş açılır." : "Sözleşme reddedildi. Düzeltip yeniden gönderebilirsiniz."}</span>
          <EylemFormu eylem={sozlesmeOnayaGonder}><input type="hidden" name="sozlesmeId" value={s.id} /><GonderButonu kucuk><Send className="size-4" /> Onaya gönder</GonderButonu></EylemFormu>
        </Kart>
      )}
      <OnayKarti u={u} belgeTipi="SOZLESME" belgeId={s.id} />

      {fiyat && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Istatistik etiket="Güncel bedel (KDV hariç)" deger={formatPara(guncelBedel)} alt={ozet.zeyilFark.isZero() ? "Zeyilname yok" : `İlk ${formatPara(s.sozlesmeBedeli)} · zeyil ${formatPara(ozet.zeyilFark)}`} />
          <Istatistik etiket="Hakediş (kümülatif)" deger={formatPara(ozet.hakedisToplam)} alt={guncelBedel.gt(0) ? `%${ozet.hakedisToplam.div(guncelBedel).mul(100).toFixed(1)} gerçekleşme` : undefined} />
          <Istatistik etiket="Kalan iş" deger={formatPara(guncelBedel.sub(ozet.hakedisToplam))} renk={guncelBedel.sub(ozet.hakedisToplam).lt(0) ? "kirmizi" : undefined} />
          <Istatistik etiket={gelir ? "Tahsil edilen (net)" : "Ödenen (net)"} deger={formatPara(ozet.odenen)} />
          <Istatistik etiket="Avans bakiyesi" deger={formatPara(bakiye)} alt={`Mahsup %${formatMiktar(s.avansMahsupOrani)}`} />
        </div>
      )}

      {s.tip === "TASERON" && onayli && (
        <Kart className="mb-5" govdeSinifi="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm">Taşerona depodan verilen malzeme ile yaptığı işin gerektirdiği miktarı karşılaştırın; fazlası hakedişten kesilir.</span>
          <Link href={`/sozlesmeler/${s.id}/mutabakat`} className={butonSinifi("ikincil", true)}>Malzeme mutabakatı</Link>
        </Kart>
      )}

      {onayli && (
        <Kart className="mb-5" baslik="Hakedişler" aciklama={gelir ? "İşverene kesilen hakedişler (gelir)" : "Karşı tarafa ödenecek hakedişler; onaylanınca proje maliyetine yazılır."}>
          {s.hakedisler.length > 0 && (
            <Tablo className="mb-4">
              <thead><tr><th>No</th><th>Dönem</th><th>Durum</th>{fiyat && <><th className="text-right">Bu dönem iş</th><th className="text-right">Kümülatif</th><th className="text-right">Kesinti</th><th className="text-right">Ödenecek</th></>}</tr></thead>
              <tbody className="rakam">
                {s.hakedisler.map((h) => (
                  <tr key={h.id}>
                    <td><Link href={`/sozlesmeler/${s.id}/hakedis/${h.id}`} className="font-medium text-marka-700 hover:underline">{h.no}. hakediş</Link></td>
                    <td className="whitespace-nowrap">{tarihTR(h.donemBaslangic)} – {tarihTR(h.donemBitis)}</td>
                    <td><Rozet renk={HAKEDIS_DURUM[h.durum].renk}>{HAKEDIS_DURUM[h.durum].ad}</Rozet></td>
                    {fiyat && <>
                      <td className="text-right">{formatPara(h.buDonemIsTutari)}</td><td className="text-right">{formatPara(h.kumulatifIsTutari)}</td>
                      <td className="text-right">{formatPara(h.toplamKesinti)}</td><td className="text-right font-semibold">{formatPara(h.odenecekNetTutar)}</td>
                    </>}
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
          {hazirla && (acikH ? (
            <Uyari><Link href={`/sozlesmeler/${s.id}/hakedis/${acikH.id}`} className="underline">{acikH.no}. hakediş</Link> henüz sonuçlanmadı. Yeni hakediş, o onaylandıktan sonra açılır.</Uyari>
          ) : (
            <EylemFormu eylem={hakedisOlustur} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="sozlesmeId" value={s.id} />
              <Alan etiket="Dönem başı"><Girdi type="date" name="donemBaslangic" defaultValue={tarihInput(yeniBas)} /></Alan>
              <Alan etiket="Dönem sonu"><Girdi type="date" name="donemBitis" defaultValue={bugun} /></Alan>
              <Alan etiket="Not"><Girdi name="aciklama" /></Alan>
              <GonderButonu>+ {(sonH?.no ?? 0) + 1}. hakedişi hazırla</GonderButonu>
            </EylemFormu>
          ))}
        </Kart>
      )}

      <Kart className="mb-5" baslik={`Sözleşme kalemleri (${s.kalemler.length})`} aciklama={onayli ? "Metraj sütunu yeşil defterdeki toplamdır." : undefined} govdeSinifi="p-0 sm:p-0">
        {s.kalemler.length === 0 ? <div className="p-4 text-sm text-slate-500">Kalem yok. {s.fiyatTipi === "GOTURU" ? "Götürü bedel esas alınır." : "Aşağıdan kalem ekleyin."}</div> : (
          <Tablo>
            <thead><tr><th>#</th><th>Poz / tanım</th><th className="text-right">Miktar</th>{fiyat && <><th className="text-right">Birim fiyat</th><th className="text-right">Tutar</th></>}{onayli && <th className="text-right">Metraj</th>}<th /></tr></thead>
            <tbody className="rakam">
              {s.kalemler.map((k) => {
                const m = metraj.get(k.id) ?? d(0);
                const yuzde = d(k.miktar).gt(0) ? m.div(k.miktar).mul(100) : d(0);
                return (
                  <tr key={k.id}>
                    <td className="text-xs text-slate-500">{k.siraNo}</td>
                    <td><span className="font-medium">{k.tanim}</span>{k.pozNo && <span className="ml-1 text-xs text-slate-500">{k.pozNo}</span>}{k.zeyilname && <Rozet renk="sari">Zeyil {k.zeyilname.no}</Rozet>}</td>
                    <td className="whitespace-nowrap text-right">{formatMiktar(k.miktar)} {BIRIM_ETIKET[k.birim]}</td>
                    {fiyat && <><td className="text-right">{formatPara(k.birimFiyat)}</td><td className="text-right">{formatPara(k.tutar)}</td></>}
                    {onayli && <td className={`whitespace-nowrap text-right ${yuzde.gt(100) ? "text-red-600" : ""}`}>{formatMiktar(m)} <span className="text-xs text-slate-500">%{yuzde.toFixed(0)}</span></td>}
                    <td>{taslak && yonet && <SilButonu eylem={sozlesmeKalemSil} id={k.id} onay={`"${k.tanim}" silinsin mi?`} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </Tablo>
        )}
        {taslak && yonet && (
          <div className="border-t border-slate-100 p-4">
            <EylemFormu eylem={sozlesmeKalemEkle} sifirla className="grid gap-3 sm:grid-cols-6">
              <input type="hidden" name="sozlesmeId" value={s.id} />
              <Alan etiket="Poz no"><Girdi name="pozNo" /></Alan>
              <Alan etiket="Tanım" zorunlu className="sm:col-span-2"><Girdi name="tanim" required /></Alan>
              <Alan etiket="Birim"><Secim name="birim" required><option value="">—</option>{BIRIMLER.map((b) => <option key={b} value={b}>{BIRIM_ETIKET[b]}</option>)}</Secim></Alan>
              <Alan etiket="Miktar"><SayiGirdi name="miktar" required /></Alan>
              <Alan etiket="Birim fiyat (₺)"><SayiGirdi name="birimFiyat" required /></Alan>
              <div className="sm:col-span-6"><GonderButonu kucuk>+ Kalem ekle</GonderButonu></div>
            </EylemFormu>
          </div>
        )}
      </Kart>

      {onayli && (
        <Kart className="mb-5" baslik="Yeşil defter (metraj)" aciklama="Yapılan işin ölçüsü. Hakediş, dönem sonuna kadarki toplam metrajdan hesaplanır."
          eylem={hazirla && imalatBekleyen > 0 && <EylemFormu eylem={imalattanAktar}><input type="hidden" name="sozlesmeId" value={s.id} /><GonderButonu kucuk tur="ikincil">İmalattan aktar ({imalatBekleyen})</GonderButonu></EylemFormu>}>
          {hazirla && s.kalemler.length > 0 && (
            <EylemFormu eylem={yesilDefterEkle} temizle={["adet", "en", "boy", "yukseklik", "miktar"]} className="mb-4 grid gap-3 sm:grid-cols-4 lg:grid-cols-9">
              <Alan etiket="Kalem" zorunlu className="sm:col-span-2 lg:col-span-3">
                <Secim name="sozlesmeKalemiId" required><option value="">—</option>{s.kalemler.map((k) => <option key={k.id} value={k.id}>{k.siraNo}. {k.tanim} ({BIRIM_ETIKET[k.birim]})</option>)}</Secim>
              </Alan>
              <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugun} /></Alan>
              <Alan etiket="Mahal"><Girdi name="mahal" placeholder="A Blok 2. kat" /></Alan>
              <Alan etiket="Adet"><SayiGirdi name="adet" /></Alan>
              <Alan etiket="En"><SayiGirdi name="en" /></Alan>
              <Alan etiket="Boy"><SayiGirdi name="boy" /></Alan>
              <Alan etiket="Yükseklik"><SayiGirdi name="yukseklik" /></Alan>
              <Alan etiket="Ya da miktar" ipucu="Ölçü yoksa" className="lg:col-span-2"><SayiGirdi name="miktar" /></Alan>
              <Alan etiket="Açıklama" className="sm:col-span-2 lg:col-span-5"><Girdi name="aciklama" /></Alan>
              <div className="flex items-end"><GonderButonu>Ekle</GonderButonu></div>
            </EylemFormu>
          )}
          {defter.length === 0 ? <p className="text-sm text-slate-500">Henüz metraj girilmedi.</p> : (
            <Tablo>
              <thead><tr><th>Tarih</th><th>Kalem</th><th>Mahal / açıklama</th><th>Ölçü</th><th className="text-right">Miktar</th><th>Hakediş</th><th /></tr></thead>
              <tbody className="rakam">
                {defter.map((y) => (
                  <tr key={y.id}>
                    <td className="whitespace-nowrap">{tarihTR(y.tarih)}</td>
                    <td>{y.sozlesmeKalemi.siraNo}. {y.sozlesmeKalemi.tanim}</td>
                    <td className="text-slate-600">{[y.mahal, y.aciklama].filter(Boolean).join(" · ")}{y.imalatKaydiId && <Rozet>imalat</Rozet>}</td>
                    <td className="whitespace-nowrap text-xs text-slate-500">{[y.adet, y.en, y.boy, y.yukseklik].filter((x) => x !== null).map((x) => formatMiktar(x)).join(" × ")}</td>
                    <td className="whitespace-nowrap text-right font-medium">{formatMiktar(y.miktar)} {BIRIM_ETIKET[y.sozlesmeKalemi.birim]}</td>
                    <td>{y.hakedis ? `${y.hakedis.no}.` : "—"}</td>
                    <td>{hazirla && (!y.hakedis || ["TASLAK", "REDDEDILDI"].includes(y.hakedis.durum)) && <SilButonu eylem={yesilDefterSil} id={y.id} onay="Metraj satırı silinsin mi?" />}</td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>
      )}

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Kart baslik="Sözleşme şartları">
          {taslak && yonet ? (
            <EylemFormu eylem={sozlesmeGuncelle} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="sozlesmeId" value={s.id} />
              <Alan etiket="Konu" zorunlu className="sm:col-span-2"><Girdi name="konu" defaultValue={s.konu} required /></Alan>
              <Alan etiket="Fiyat tipi"><Secim name="fiyatTipi" defaultValue={s.fiyatTipi}><option value="BIRIM_FIYAT">Birim fiyat</option><option value="GOTURU">Götürü</option><option value="KARMA">Karma</option></Secim></Alan>
              <Alan etiket="Götürü bedel (₺)" ipucu="Kalem varsa kalemler toplamı esas"><SayiGirdi name="sozlesmeBedeli" defaultValue={String(s.sozlesmeBedeli)} /></Alan>
              <Alan etiket="İmza"><Girdi type="date" name="imzaTarihi" defaultValue={tarihInput(s.imzaTarihi)} /></Alan>
              <Alan etiket="Başlangıç"><Girdi type="date" name="baslangic" defaultValue={tarihInput(s.baslangic)} /></Alan>
              <Alan etiket="Bitiş"><Girdi type="date" name="bitis" defaultValue={tarihInput(s.bitis)} /></Alan>
              <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={String(s.kdvOrani)} /></Alan>
              <Alan etiket="Teminat (%)"><SayiGirdi name="teminatOrani" defaultValue={String(s.teminatOrani)} /></Alan>
              <Alan etiket="Avans mahsup (%)"><SayiGirdi name="avansMahsupOrani" defaultValue={String(s.avansMahsupOrani)} /></Alan>
              <Alan etiket="Stopaj (%)"><SayiGirdi name="stopajOrani" defaultValue={String(s.stopajOrani)} /></Alan>
              <Alan etiket="KDV tevkifatı"><Secim name="tevkifatOrani" defaultValue={s.tevkifatOrani ?? ""}><option value="">Yok</option>{["2/10", "3/10", "4/10", "5/10", "7/10", "9/10"].map((t) => <option key={t}>{t}</option>)}</Secim></Alan>
              <Alan etiket="Not" className="sm:col-span-2"><Girdi name="aciklama" defaultValue={s.aciklama ?? ""} /></Alan>
              <div><GonderButonu kucuk>Kaydet</GonderButonu></div>
            </EylemFormu>
          ) : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {[
                ["Fiyat tipi", { BIRIM_FIYAT: "Birim fiyat", GOTURU: "Götürü", KARMA: "Karma" }[s.fiyatTipi]], ["KDV", `%${formatMiktar(s.kdvOrani)}`],
                ["Teminat kesintisi", `%${formatMiktar(s.teminatOrani)}`], ["Avans mahsubu", `%${formatMiktar(s.avansMahsupOrani)}`],
                ["Stopaj", `%${formatMiktar(s.stopajOrani)}`], ["KDV tevkifatı", s.tevkifatOrani ?? "Yok"],
                ["Başlangıç", tarihTR(s.baslangic)], ["Bitiş", tarihTR(s.bitis)],
              ].map(([a, b]) => <div key={a}><dt className="text-xs text-slate-500">{a}</dt><dd className="font-medium">{b}</dd></div>)}
              {s.aciklama && <div className="col-span-2"><dt className="text-xs text-slate-500">Not</dt><dd>{s.aciklama}</dd></div>}
            </dl>
          )}
        </Kart>

        <div className="space-y-5">
          <Kart baslik={`Zeyilnameler (${s.zeyilnameler.length})`} aciklama="Ek protokol: süre uzatımı, bedel artışı/azalışı veya yeni iş kalemi.">
            {s.zeyilnameler.length > 0 && (
              <ul className="mb-3 divide-y divide-slate-100 text-sm">
                {s.zeyilnameler.map((z) => <li key={z.id} className="flex justify-between gap-3 py-2"><span><b>{z.no}.</b> {z.konu} <span className="text-xs text-slate-500">{tarihTR(z.tarih)}{z.yeniBitis && ` · yeni bitiş ${tarihTR(z.yeniBitis)}`}</span></span>{fiyat && <span className="rakam whitespace-nowrap">{formatPara(z.bedelFarki)}</span>}</li>)}
              </ul>
            )}
            {onayli && yonet ? (
              <Acilir ozet={<span className={butonSinifi("ikincil", true)}>+ Zeyilname</span>}>
                <EylemFormu eylem={zeyilnameEkle} sifirla className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="sozlesmeId" value={s.id} />
                  <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugun} /></Alan>
                  <Alan etiket="Yeni bitiş tarihi"><Girdi type="date" name="yeniBitis" /></Alan>
                  <Alan etiket="Konu" zorunlu className="sm:col-span-2"><Girdi name="konu" required placeholder="Örn. Çatı izolasyonu ek iş" /></Alan>
                  <Alan etiket="Bedel farkı (₺)" ipucu="Yeni kalem eklemiyorsanız; azalış için eksi"><Girdi name="bedelFarki" inputMode="decimal" /></Alan>
                  <div className="sm:col-span-2 text-xs font-semibold text-slate-500">Yeni iş kalemi (isteğe bağlı)</div>
                  <Alan etiket="Tanım" className="sm:col-span-2"><Girdi name="k_tanim" /></Alan>
                  <Alan etiket="Birim"><Secim name="k_birim"><option value="">—</option>{BIRIMLER.map((b) => <option key={b} value={b}>{BIRIM_ETIKET[b]}</option>)}</Secim></Alan>
                  <Alan etiket="Miktar"><SayiGirdi name="k_miktar" /></Alan>
                  <Alan etiket="Birim fiyat (₺)"><SayiGirdi name="k_birimFiyat" /></Alan>
                  <div className="flex items-end"><GonderButonu kucuk>Ekle</GonderButonu></div>
                </EylemFormu>
              </Acilir>
            ) : s.zeyilnameler.length === 0 && <p className="text-sm text-slate-500">{taslak ? "Taslak sözleşme doğrudan düzenlenir." : "Zeyilname yok."}</p>}
          </Kart>

          <Kart baslik={gelir ? "Alınan avanslar" : "Verilen avanslar"} aciklama={`Hakedişlerden %${formatMiktar(s.avansMahsupOrani)} oranında, bakiye bitene kadar mahsup edilir.`}>
            {s.avanslar.length === 0 ? <p className="mb-3 text-sm text-slate-500">Avans yok.</p> : (
              <ul className="mb-3 divide-y divide-slate-100 text-sm">
                {s.avanslar.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-2"><span>{tarihTR(a.tarih)} {a.aciklama && <span className="text-slate-500">· {a.aciklama}</span>}</span><span className="flex items-center gap-2"><span className="rakam">{formatPara(a.tutar)}</span>{yonet && <SilButonu eylem={avansSil} id={a.id} onay="Avans silinsin mi?" />}</span></li>)}
              </ul>
            )}
            {onayli && yonet && (
              <EylemFormu eylem={avansEkle} sifirla className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="sozlesmeId" value={s.id} />
                <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugun} /></Alan>
                <Alan etiket="Tutar (₺)"><SayiGirdi name="tutar" required /></Alan>
                <Alan etiket="Açıklama"><Girdi name="aciklama" /></Alan>
                <GonderButonu kucuk tur="ikincil">+ Avans</GonderButonu>
              </EylemFormu>
            )}
          </Kart>
        </div>
      </div>
      {!onayli && !taslak && s.durum !== "ONAYDA" && <BosDurum baslik="Sözleşme iptal edildi" />}
    </>
  );
}
