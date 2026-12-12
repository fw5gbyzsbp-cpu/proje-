import Link from "next/link";
import { FileDown } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { gunlukRapor, toplamKisi } from "@/modules/gunluk/service";
import { gunlukRaporKaydet, gunlukRaporOnay } from "@/modules/gunluk/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { Alan, Girdi, Istatistik, Kart, MetinAlani, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi, clsx } from "@/components/ui";
import { BELGE_DURUM, zamanTR } from "@/lib/etiket";
import { formatMiktar } from "@/lib/para";
import { BIRIM_ETIKET } from "@/lib/birim";

export const metadata = { title: "Günlük Faaliyet Raporu" };
const HAVA = ["Güneşli", "Parçalı bulutlu", "Bulutlu", "Yağmurlu", "Sağanak", "Karlı", "Rüzgârlı", "Sisli", "Don"];
const CALISMA = ["Normal çalışma", "Yağış nedeniyle yarım gün", "Yağış nedeniyle çalışılmadı", "Resmi tatil – nöbetçi ekip", "İş durdurma"];

export default async function GunlukRaporSayfasi({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarih = gecerliTarih((await searchParams).tarih);
  const { u, proje } = await projeSayfasi(projeId);
  const yaz = projeYetkisiVar(u, projeId, "gunluk-rapor:yonet");
  const onayla = projeYetkisiVar(u, projeId, "saha:kilitli-duzenle");
  const { rapor, ozet } = await gunlukRapor(projeId, tarih);
  const kilitli = rapor?.durum === "ONAYLANDI";
  const son = await prisma.gunlukRapor.findMany({ where: { projeId, tarih: { gte: new Date(Date.parse(`${tarih}T00:00:00Z`) - 13 * 86_400_000), lte: new Date(`${tarih}T00:00:00Z`) } }, select: { tarih: true, durum: true } });
  const gunler = Array.from({ length: 14 }, (_, i) => new Date(Date.parse(`${tarih}T00:00:00Z`) - (13 - i) * 86_400_000).toISOString().slice(0, 10));
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const giris = projeYetkisiVar(u, projeId, "saha:giris");
  /** Kaynak sayfa: verinin girildiği ekran, aynı gün açılır */
  const kaynak = (yol: string) => `/projeler/${projeId}/${yol}?tarih=${tarih}`;
  const gir = (yol: string, ad: string) => giris ? <Link href={kaynak(yol)} className={butonSinifi("ikincil", true)}>{ad} →</Link> : undefined;
  const bos = (metin: string, ...linkler: (React.ReactNode | undefined)[]) => (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-slate-500"><span>{metin}</span><span className="flex flex-wrap gap-2">{linkler}</span></div>
  );

  return (
    <>
      <SayfaBasligi
        ust={<Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link>}
        baslik="Günlük Faaliyet Raporu"
        aciklama="Puantaj, ekipman, beton, demir, malzeme ve imalat kayıtları otomatik toplanır; siz hava durumu ve yapılan işleri yazarsınız."
        eylem={<a href={`/api/gunluk-rapor?projeId=${projeId}&tarih=${tarih}`} className={butonSinifi("ikincil")}><FileDown className="size-4" /> Word indir</a>}
      />
      <div className="mb-4 print:hidden"><TarihGezgini yol={`/projeler/${projeId}/gunluk-rapor`} tarih={tarih} /></div>
      <div className="mb-5 flex flex-wrap gap-1 print:hidden" aria-label="Son 14 gün">
        {gunler.map((g) => { const r = son.find((x) => x.tarih.toISOString().slice(0, 10) === g); const pazar = new Date(`${g}T00:00:00Z`).getUTCDay() === 0; return (
          <Link key={g} href={`?tarih=${g}`} title={r ? BELGE_DURUM[r.durum].ad : "Rapor yok"} className={clsx("flex w-9 flex-col items-center rounded-md py-1 text-[11px] ring-1",
            g === tarih ? "ring-2 ring-marka-500" : "ring-slate-200",
            r?.durum === "ONAYLANDI" ? "bg-emerald-50 text-emerald-800" : r ? "bg-amber-50 text-amber-800" : pazar ? "bg-slate-50 text-slate-400" : "bg-white text-slate-500")}>
            <span className="font-semibold">{g.slice(8)}</span><span>{r?.durum === "ONAYLANDI" ? "✓" : r ? "•" : "–"}</span>
          </Link>
        ); })}
      </div>

      <div hidden>
        <span data-ozet="Tarih" data-ozet-hep>{new Date(`${tarih}T00:00:00Z`).toLocaleDateString("tr-TR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })}</span>
        {rapor?.havaDurumu && <span data-ozet="Hava" data-ozet-hep>{[rapor.havaDurumu, rapor.sicaklikMax != null ? `${rapor.sicaklikMax} °C` : null].filter(Boolean).join(", ")}</span>}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href={kaynak("puantaj")} className="rounded-xl hover:ring-2 hover:ring-marka-500"><Istatistik etiket="Sahadaki toplam kişi" deger={String(toplamKisi(ozet))} alt={`${ozet.kadroluToplam} kadrolu · ${ozet.taseronPersonelToplam + ozet.taseronEkipToplam} taşeron`} /></Link>
        <Link href={kaynak("ekipman")} className="rounded-xl hover:ring-2 hover:ring-marka-500"><Istatistik etiket="Çalışan ekipman" deger={String(ozet.ekipman.filter((e) => e.calisma > 0).length)} alt={`${formatMiktar(ozet.ekipman.reduce((t, e) => t + e.calisma, 0))} saat`} /></Link>
        <Link href={kaynak("beton")} className="rounded-xl hover:ring-2 hover:ring-marka-500"><Istatistik etiket="Dökülen beton" deger={`${formatMiktar(ozet.betonToplam)} m³`} alt={`${ozet.beton.length} mikser`} /></Link>
        <Link href={kaynak("demir")} className="rounded-xl hover:ring-2 hover:ring-marka-500"><Istatistik etiket="Gelen demir" deger={`${formatMiktar(ozet.demirToplamKg / 1000)} ton`} /></Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Kart className="lg:col-span-2" baslik={<span className="flex items-center gap-2">Rapor {rapor ? <Rozet renk={BELGE_DURUM[rapor.durum].renk}>{BELGE_DURUM[rapor.durum].ad}</Rozet> : <Rozet>Yazılmadı</Rozet>}</span>}
          aciklama={rapor ? `Hazırlayan: ${rapor.hazirlayan?.adSoyad ?? "—"} · son değişiklik ${zamanTR(rapor.updatedAt)}` : undefined}>
          {kilitli && <div className="mb-3"><Uyari tur="basari">Onaylı rapor kilitlidir; rakamlar onay anındaki hâliyle dondurulmuştur.</Uyari></div>}
          <EylemFormu eylem={gunlukRaporKaydet} className="space-y-3">
            <fieldset disabled={!yaz || kilitli} className="space-y-3">
              <input type="hidden" name="projeId" value={projeId} />
              <input type="hidden" name="tarih" value={tarih} />
              <div className="grid grid-cols-3 gap-3">
                <Alan etiket="Hava durumu"><Secim name="havaDurumu" defaultValue={s(rapor?.havaDurumu)}><option value="">—</option>{HAVA.map((h) => <option key={h}>{h}</option>)}</Secim></Alan>
                <Alan etiket="En düşük °C"><SayiGirdi name="sicaklikMin" defaultValue={s(rapor?.sicaklikMin)} /></Alan>
                <Alan etiket="En yüksek °C"><SayiGirdi name="sicaklikMax" defaultValue={s(rapor?.sicaklikMax)} /></Alan>
              </div>
              <Alan etiket="Çalışma durumu"><Girdi name="calismaDurumu" list="calisma-durumu" defaultValue={s(rapor?.calismaDurumu) || "Normal çalışma"} /><datalist id="calisma-durumu">{CALISMA.map((c) => <option key={c} value={c} />)}</datalist></Alan>
              <Alan etiket="Yapılan işler" zorunlu><MetinAlani name="yapilanIsler" rows={5} defaultValue={s(rapor?.yapilanIsler)} placeholder={"• B Blok 3. kat döşeme betonu döküldü\n• A Blok 4. kat kolon kalıpları kuruldu"} /></Alan>
              <Alan etiket="Şantiye notları (sorunlar, ziyaretçiler, talimatlar)"><MetinAlani name="santiyeNotlari" rows={3} defaultValue={s(rapor?.santiyeNotlari)} /></Alan>
              <Alan etiket="İSG notları"><MetinAlani name="isgNotlari" rows={2} defaultValue={s(rapor?.isgNotlari)} placeholder="Tehlikeli durum, ramak kala, eğitim…" /></Alan>
              {yaz && !kilitli && <GonderButonu>Kaydet</GonderButonu>}
            </fieldset>
          </EylemFormu>
          {rapor && onayla && (
            <EylemFormu eylem={gunlukRaporOnay} className="mt-3 border-t border-slate-100 pt-3" onay={kilitli ? "Onay geri alınsın mı?" : "Rapor onaylansın mı? Saha rakamları bu hâliyle dondurulur."}>
              <input type="hidden" name="id" value={rapor.id} />
              {kilitli && <input type="hidden" name="islem" value="geri" />}
              <button className={butonSinifi(kilitli ? "ikincil" : "birincil")}>{kilitli ? "Onayı geri al" : "Onayla ve kilitle"}</button>
            </EylemFormu>
          )}
        </Kart>

        <div className="space-y-5 lg:col-span-3">
          <Kart baslik="Personel" eylem={ozet.personel.length + ozet.taseronEkip.length ? gir("puantaj", "Puantaj") : undefined} govdeSinifi="p-0 sm:p-0">
            {ozet.personel.length + ozet.taseronEkip.length === 0 ? bos("Bu gün puantaj girilmemiş.", gir("puantaj", "Puantaj gir"), gir("taseron", "Taşeron ekibi gir")) : (
              <Tablo>
                <thead><tr><th>Meslek / ekip</th><th className="text-right">Kadrolu</th><th className="text-right">Taşeron</th></tr></thead>
                <tbody>
                  {ozet.personel.map((p) => <tr key={p.meslek}><td>{p.meslek}</td><td className="rakam text-right">{p.kadrolu || ""}</td><td className="rakam text-right">{p.taseron || ""}</td></tr>)}
                  {ozet.taseronEkip.map((t, i) => <tr key={`t${i}`}><td>{t.taseron}{t.meslek ? ` · ${t.meslek}` : ""}{t.mahal ? <span className="text-xs text-slate-500"> ({t.mahal})</span> : ""}</td><td /><td className="rakam text-right">{t.kisi}</td></tr>)}
                  <tr className="font-semibold"><td>Toplam {ozet.izinliRaporlu ? <span className="text-xs font-normal text-slate-500">(+{ozet.izinliRaporlu} izinli/raporlu/devamsız)</span> : null}</td><td className="rakam text-right">{ozet.kadroluToplam}</td><td className="rakam text-right">{ozet.taseronPersonelToplam + ozet.taseronEkipToplam}</td></tr>
                </tbody>
              </Tablo>
            )}
          </Kart>
          <Kart baslik="Ekipman" eylem={ozet.ekipman.length ? gir("ekipman", "Ekipman puantajı") : undefined} govdeSinifi="p-0 sm:p-0">
            {ozet.ekipman.length === 0 ? bos("Bu gün ekipman çalışması girilmemiş.", gir("ekipman", "Ekipman gir")) : (
              <Tablo><thead><tr><th>Ekipman</th><th className="text-right">Çalışma sa</th><th className="text-right">Bekleme</th><th className="text-right">Arıza</th><th className="text-right">Sefer</th></tr></thead>
                <tbody>{ozet.ekipman.map((e, i) => <tr key={i}><td>{e.ad}</td><td className="rakam text-right">{formatMiktar(e.calisma)}</td><td className="rakam text-right">{e.bekleme ? formatMiktar(e.bekleme) : ""}</td><td className="rakam text-right">{e.ariza ? formatMiktar(e.ariza) : ""}</td><td className="rakam text-right">{e.sefer ?? ""}</td></tr>)}</tbody>
              </Tablo>
            )}
          </Kart>
          <Kart baslik="Gelen malzeme" govdeSinifi="p-0 sm:p-0">
            {ozet.beton.length + ozet.demir.length + ozet.duvar.length + ozet.teslimat.length === 0 ? bos("Bu gün malzeme girişi yok.", gir("beton", "Beton"), gir("demir", "Demir"), gir("duvar", "Bims / tuğla")) : (
              <Tablo><thead><tr><th>Malzeme</th><th>Detay</th><th className="text-right">Miktar</th></tr></thead>
                <tbody>
                  {ozet.beton.map((b, i) => <tr key={`b${i}`}><td>Beton {b.sinif}</td><td className="text-xs">{b.mahal} · {b.tedarikci ?? ""} · irs. {b.irsaliye}</td><td className="rakam text-right">{formatMiktar(b.m3)} m³</td></tr>)}
                  {ozet.demir.map((d, i) => <tr key={`d${i}`}><td>Demir {d.caplar}</td><td className="text-xs">{d.tedarikci ?? ""} · irs. {d.irsaliye}</td><td className="rakam text-right">{formatMiktar(d.kg)} kg</td></tr>)}
                  {ozet.duvar.map((d, i) => <tr key={`w${i}`}><td>{d.malzeme}</td><td className="text-xs">{d.irsaliye ? `irs. ${d.irsaliye}` : ""}</td><td className="rakam text-right">{formatMiktar(d.adet)} ad</td></tr>)}
                  {ozet.teslimat.map((d, i) => <tr key={`s${i}`}><td>{d.tedarikci}</td><td className="text-xs">{d.kalemler}</td><td className="text-right text-xs">irs. {d.irsaliye}</td></tr>)}
                </tbody>
              </Tablo>
            )}
          </Kart>
          {rapor?.yapilanIsler && <div hidden><span data-ozet="Yapılan işler" data-ozet-hep>{rapor.yapilanIsler.replace(/\s*\n\s*/g, " ").slice(0, 190)}</span></div>}
          <Kart baslik="İmalat / ilerleme" eylem={ozet.imalat.length ? gir("imalat", "İmalat") : undefined} govdeSinifi="p-0 sm:p-0">
            {ozet.imalat.length === 0 ? bos("Bu gün imalat girilmemiş.", gir("imalat", "İmalat gir")) : (
              <Tablo><thead><tr><th>İmalat</th><th>Mahal</th><th className="text-right">Miktar</th></tr></thead>
                <tbody>{ozet.imalat.map((m, i) => <tr key={i}><td>{m.tanim}{m.taseron && <div className="text-xs text-slate-500">{m.taseron}</div>}</td><td className="text-xs">{m.mahal ?? ""}</td><td className="rakam text-right">{formatMiktar(m.miktar)} {BIRIM_ETIKET[m.birim as keyof typeof BIRIM_ETIKET] ?? m.birim}</td></tr>)}</tbody>
              </Tablo>
            )}
          </Kart>
        </div>
      </div>
    </>
  );
}
