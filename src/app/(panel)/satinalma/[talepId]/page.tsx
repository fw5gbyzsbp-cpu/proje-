import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, CheckCircle2, PackageCheck, Send, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import { onayKarari, siparisIptal, talepIptal, talepOnayaGonder, teklifEkle, teklifSec, teklifSil, teslimAl } from "@/modules/satinalma/actions";
import { talepleriGetir, TALEP_TIPI } from "@/modules/satinalma/service";
import { teklifKiyasla } from "@/modules/satinalma/hesap";
import { adimiOnaylayabilir, onayTalebiDetay } from "@/modules/onay/service";
import { AsamaKutulari } from "@/components/asama-kutulari";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, Girdi, Kart, MetinAlani, Onay, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi, clsx } from "@/components/ui";
import { BIRIM_ETIKET } from "@/lib/birim";
import { tarihTR, zamanTR } from "@/lib/etiket";
import { d, formatMiktar, formatPara } from "@/lib/para";

export const metadata = { title: "Satın Alma Talebi" };

export default async function TalepDetay({ params }: { params: Promise<{ talepId: string }> }) {
  const { talepId } = await params;
  const u = await oturumGerekli();
  const [ozet] = await talepleriGetir({ id: talepId });
  if (!ozet || !projeYetkisiVar(u, ozet.projeId, "proje:goruntule")) notFound();
  const projeId = ozet.projeId;
  const yonet = projeYetkisiVar(u, projeId, "satinalma:yonet");
  const talepEden = projeYetkisiVar(u, projeId, "satinalma:talep");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");

  const [talep, tedarikciler, ayar] = await Promise.all([
    prisma.satinAlmaTalebi.findUniqueOrThrow({
      where: { id: talepId },
      include: {
        kalemler: { orderBy: { siraNo: "asc" } },
        teklifler: { include: { tedarikci: true, kalemler: true }, orderBy: { createdAt: "asc" } },
        siparisler: { include: { tedarikci: true, kalemler: { orderBy: { siraNo: "asc" } }, irsaliyeler: { include: { kalemler: true }, orderBy: { createdAt: "asc" } } }, orderBy: { createdAt: "desc" } },
      },
    }),
    prisma.cari.findMany({ where: { deletedAt: null, OR: [{ tipler: { has: "TEDARIKCI" } }, { tipler: { has: "TASERON" } }] }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
  ]);
  const talepEdenKisi = talep.talepEdenId ? await prisma.user.findUnique({ where: { id: talep.talepEdenId }, select: { adSoyad: true } }) : null;
  const siparis = talep.siparisler.find((s) => s.durum !== "IPTAL") ?? null;
  const onaylar = [...(await onayTalebiDetay("SATIN_ALMA_TALEBI", talep.id)), ...(siparis ? await onayTalebiDetay("SIPARIS", siparis.id) : [])];
  const acikOnay = onaylar.find((o) => o.durum === "ONAYDA");
  const acikAdim = acikOnay?.rota.adimlar.find((a) => a.sira === acikOnay.mevcutSira);
  const onaylayabilir = !!acikOnay && !!acikAdim && adimiOnaylayabilir(u, acikAdim, acikOnay.projeId);
  const kiyas = teklifKiyasla(talep.kalemler, talep.teklifler.map((t) => ({ id: t.id, vadeGun: t.vadeGun, teslimGun: t.teslimGun, kalemler: t.kalemler })));
  const teklifAcik = ["ONAYLANDI", "TEKLIF_TOPLANIYOR"].includes(talep.durum);

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/satinalma" className="hover:underline">Satın Alma</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{ozet.proje.ad}</Link></>}
        baslik={<span className="inline-flex flex-wrap items-center gap-2"><span className="font-mono">{talep.no}</span>{talep.aciliyet === 1 && <Rozet renk="kirmizi">Acil</Rozet>}<Rozet>{TALEP_TIPI[talep.tip]}</Rozet></span>}
        aciklama={<>{talepEdenKisi?.adSoyad ?? "—"} · {tarihTR(talep.talepTarihi)}{talep.ihtiyacTarihi && ` · ihtiyaç ${tarihTR(talep.ihtiyacTarihi)}`}{talep.aciklama && ` · ${talep.aciklama}`}</>}
        eylem={talepEden && !["SIPARISE_DONUSTU", "IPTAL"].includes(talep.durum) && (
          <EylemFormu eylem={talepIptal} onay={`${talep.no} iptal edilsin mi?`}><input type="hidden" name="talepId" value={talep.id} /><GonderButonu tur="hayalet" kucuk>Talebi iptal et</GonderButonu></EylemFormu>
        )}
      />
      <div className="mb-5"><AsamaKutulari asamalar={ozet.asamalar} /></div>

      {["TASLAK", "REDDEDILDI"].includes(talep.durum) && talepEden && (
        <Kart className="mb-5" govdeSinifi="flex flex-wrap items-center gap-3">
          <span className="text-sm">{talep.durum === "TASLAK" ? "Talep taslak durumda." : "Talep reddedildi. Düzeltip yeniden gönderebilirsiniz."}</span>
          <EylemFormu eylem={talepOnayaGonder}><input type="hidden" name="talepId" value={talep.id} /><GonderButonu kucuk><Send className="size-4" /> Onaya gönder</GonderButonu></EylemFormu>
        </Kart>
      )}

      {acikOnay && (
        <Kart className={clsx("mb-5", onaylayabilir && "ring-2 ring-amber-300")} baslik={onaylayabilir ? "Onayınız bekleniyor" : `${acikAdim?.role?.ad ?? acikAdim?.user?.adSoyad ?? ""} onayı bekleniyor`}
          aciklama={`${acikOnay.belgeTipi === "SIPARIS" ? "Sipariş onayı" : "Talep onayı"} · ${acikOnay.ozet ?? ""}${acikOnay.tutar && Number(acikOnay.tutar) ? ` · ${formatPara(acikOnay.tutar)} (KDV hariç)` : ""}`}>
          {onaylayabilir ? (
            <EylemFormu eylem={onayKarari} className="space-y-3">
              <input type="hidden" name="onayTalebiId" value={acikOnay.id} />
              <Alan etiket="Not" ipucu="Reddederken zorunlu"><MetinAlani name="aciklama" placeholder="Örn. miktarı 10 ton ile sınırlayın" /></Alan>
              <div className="flex flex-wrap gap-2">
                <GonderButonu name="karar" value="ONAYLANDI"><CheckCircle2 className="size-4" /> Onayla</GonderButonu>
                <GonderButonu name="karar" value="REDDEDILDI" tur="tehlike"><XCircle className="size-4" /> Reddet</GonderButonu>
              </div>
            </EylemFormu>
          ) : <p className="text-sm text-slate-600">Bu adımı onaylama yetkiniz yok.</p>}
        </Kart>
      )}

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Kart className="lg:col-span-2" baslik="Talep kalemleri" govdeSinifi="p-0 sm:p-0">
          <Tablo>
            <thead><tr><th>#</th><th>Malzeme / hizmet</th><th className="text-right">Miktar</th><th>Not</th></tr></thead>
            <tbody className="rakam">
              {talep.kalemler.map((k, i) => <tr key={k.id}><td className="text-xs text-slate-500">{i + 1}</td><td className="font-medium">{k.tanim}</td><td className="whitespace-nowrap text-right">{formatMiktar(k.miktar)} {BIRIM_ETIKET[k.birim]}</td><td className="text-slate-600">{k.aciklama ?? ""}</td></tr>)}
            </tbody>
          </Tablo>
        </Kart>
        <Kart baslik="Onay geçmişi">
          {onaylar.length === 0 ? <p className="text-sm text-slate-500">Henüz onay süreci başlamadı.</p> : (
            <ol className="space-y-3 text-sm">
              {onaylar.slice().reverse().map((o) => (
                <li key={o.id}>
                  <div className="text-xs font-semibold text-slate-500">{o.belgeTipi === "SIPARIS" ? "Sipariş onayı" : "Talep onayı"} · {o.rota.ad}</div>
                  <ul className="mt-1 space-y-1">
                    {o.rota.adimlar.map((a) => {
                      const islem = o.islemler.filter((x) => x.sira === a.sira).at(-1);
                      const bekliyor = o.durum === "ONAYDA" && a.sira === o.mevcutSira;
                      return (
                        <li key={a.id} className="flex items-start gap-2">
                          <span className={clsx("mt-1 size-2 shrink-0 rounded-full", islem?.karar === "ONAYLANDI" ? "bg-emerald-500" : islem?.karar === "REDDEDILDI" ? "bg-red-500" : bekliyor ? "bg-amber-400" : "bg-slate-200")} />
                          <div className="min-w-0">
                            <div>{a.role?.ad ?? a.user?.adSoyad}{a.limitTutar ? <span className="text-xs text-slate-500"> (≤ {formatPara(a.limitTutar)} ise son onay)</span> : null}</div>
                            {islem && <div className="text-xs text-slate-500">{islem.karar === "ONAYLANDI" ? "Onayladı" : "Reddetti"}: {islem.user.adSoyad} · {zamanTR(islem.zaman)}{islem.aciklama && ` · “${islem.aciklama}”`}</div>}
                            {bekliyor && <div className="text-xs text-amber-700">Bekliyor</div>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {o.durum === "ONAYLANDI" && <div className="mt-1 text-xs font-medium text-emerald-700">✓ Onaylandı {zamanTR(o.tamamlanma)}</div>}
                </li>
              ))}
            </ol>
          )}
        </Kart>
      </div>

      {yonet && teklifAcik && (
        <Kart className="mb-5">
          <Acilir acik={talep.teklifler.length === 0} ozet={<span className={butonSinifi(talep.teklifler.length ? "ikincil" : "birincil")}>+ Tedarikçi teklifi gir</span>}>
            <EylemFormu eylem={teklifEkle} sifirla className="space-y-4">
              <input type="hidden" name="talepId" value={talep.id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <Alan etiket="Tedarikçi" zorunlu className="lg:col-span-2"><Secim name="tedarikciId" required><option value="">—</option>{tedarikciler.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim></Alan>
                <Alan etiket="Teklif no"><Girdi name="teklifNo" /></Alan>
                <Alan etiket="Teklif tarihi"><Girdi type="date" name="teklifTarihi" defaultValue={new Date().toISOString().slice(0, 10)} /></Alan>
                <Alan etiket="Vade (gün)"><SayiGirdi name="vadeGun" placeholder="0 = peşin" /></Alan>
                <Alan etiket="Teslim süresi (gün)"><SayiGirdi name="teslimGun" /></Alan>
                <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={String(ayar?.varsayilanKdv ?? 20)} /></Alan>
                <Alan etiket="Geçerlilik"><Girdi type="date" name="gecerlilik" /></Alan>
                <div className="flex items-end"><Onay name="nakliyeDahil" etiket="Nakliye dahil" defaultChecked /></div>
                <Alan etiket="Not" className="lg:col-span-3"><Girdi name="aciklama" /></Alan>
              </div>
              <fieldset className="rounded-lg bg-slate-50 p-3">
                <legend className="px-1 text-xs font-semibold text-slate-600">Birim fiyatlar (KDV hariç) — fiyat vermediği kalemi boş bırakın</legend>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {talep.kalemler.map((k) => <Alan key={k.id} etiket={`${k.tanim} · ${formatMiktar(k.miktar)} ${BIRIM_ETIKET[k.birim]}`}><SayiGirdi name={`fiyat_${k.id}`} placeholder={`₺ / ${BIRIM_ETIKET[k.birim]}`} /></Alan>)}
                </div>
              </fieldset>
              <GonderButonu>Teklifi kaydet</GonderButonu>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}

      {talep.teklifler.length > 0 && fiyat && (
        <Kart className="mb-5" baslik="Teklif karşılaştırma" aciklama="Yeşil: o kalemde en ucuz fiyat · ★: tüm kalemlere fiyat veren en ucuz teklif · tutarlar KDV hariç" govdeSinifi="p-0 sm:p-0">
          <Tablo>
            <thead>
              <tr>
                <th className="min-w-44">Kalem</th>
                {talep.teklifler.map((t) => (
                  <th key={t.id} className={clsx("min-w-40 text-right", t.secildi && "bg-emerald-50")}>
                    <div className="font-semibold text-slate-900">{kiyas.enUcuzTeklif === t.id && "★ "}{t.tedarikci.unvan}</div>
                    <div className="font-normal">{t.teklifNo ?? ""} {tarihTR(t.teklifTarihi)}</div>
                    {t.secildi && <Rozet renk="yesil">Seçildi</Rozet>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="rakam">
              {talep.kalemler.map((k) => (
                <tr key={k.id}>
                  <td>{k.tanim}<div className="text-xs text-slate-500">{formatMiktar(k.miktar)} {BIRIM_ETIKET[k.birim]}</div></td>
                  {talep.teklifler.map((t) => {
                    const h = kiyas.hucre.get(k.id)?.get(t.id);
                    const enUcuz = kiyas.enUcuzKalem.get(k.id)?.has(t.id);
                    return (
                      <td key={t.id} data-en-ucuz={enUcuz ? "1" : undefined} className={clsx("text-right", enUcuz && "bg-emerald-50 font-semibold text-emerald-800")}>
                        {h ? <>{formatPara(h.birimFiyat)}<div className="text-xs font-normal text-slate-500">{formatPara(h.tutar)}</div></> : <span className="text-xs text-slate-400">fiyat yok</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot className="rakam">
              <tr><td>Toplam (KDV hariç)</td>{talep.teklifler.map((t) => { const o = kiyas.teklifler.get(t.id)!; return <td key={t.id} className={clsx("text-right", kiyas.enUcuzTeklif === t.id && "text-emerald-700")}>{formatPara(o.tutar)}{!o.tam && <div className="text-xs font-normal text-red-600">{o.eksikKalem} kalem eksik</div>}</td>; })}</tr>
              <tr className="font-normal"><td>KDV dahil</td>{talep.teklifler.map((t) => <td key={t.id} className="text-right">{formatPara(kiyas.teklifler.get(t.id)!.toplam)}</td>)}</tr>
              <tr className="font-normal"><td>Vade / teslim</td>{talep.teklifler.map((t) => <td key={t.id} className="text-right text-xs">{t.vadeGun ? `${t.vadeGun} gün vade` : "Peşin"} · {t.teslimGun !== null ? `${t.teslimGun} günde teslim` : "teslim ?"}<div>{t.nakliyeDahil ? "Nakliye dahil" : "Nakliye hariç"}</div></td>)}</tr>
              {yonet && talep.durum === "TEKLIF_TOPLANIYOR" && (
                <tr className="font-normal"><td />{talep.teklifler.map((t) => (
                  <td key={t.id} className="text-right align-top">
                    <EylemFormu eylem={teklifSec} className="space-y-1">
                      <input type="hidden" name="teklifId" value={t.id} />
                      {kiyas.enUcuzTeklif && kiyas.enUcuzTeklif !== t.id && <Girdi name="gerekce" placeholder="Seçim gerekçesi (zorunlu)" className="!min-h-8 text-xs" />}
                      <GonderButonu kucuk><Award className="size-3.5" /> Bu teklifi seç</GonderButonu>
                    </EylemFormu>
                    <div className="mt-1"><SilButonu eylem={teklifSil} id={t.id} onay={`${t.tedarikci.unvan} teklifi silinsin mi?`} /></div>
                  </td>
                ))}</tr>
              )}
            </tfoot>
          </Tablo>
          {kiyas.kalemBazliEnIyi && kiyas.enUcuzTeklif && kiyas.kalemBazliEnIyi.lt(kiyas.teklifler.get(kiyas.enUcuzTeklif)!.tutar) && (
            <div className="border-t border-slate-100 p-3 text-sm text-slate-700">💡 Her kalem en ucuz tedarikçiden alınırsa toplam <b>{formatPara(kiyas.kalemBazliEnIyi)}</b> olur (en ucuz tam tekliften <b>{formatPara(kiyas.teklifler.get(kiyas.enUcuzTeklif)!.tutar.sub(kiyas.kalemBazliEnIyi))}</b> daha az). Bunun için talebi kalemlere bölebilirsiniz.</div>
          )}
        </Kart>
      )}

      {siparis && (
        <Kart className="mb-5" baslik={<span className="inline-flex items-center gap-2"><PackageCheck className="size-4" /> Sipariş {siparis.no}</span>}
          aciklama={`${siparis.tedarikci.unvan} · ${tarihTR(siparis.siparisTarihi)}${siparis.teslimTarihi ? ` · beklenen teslim ${tarihTR(siparis.teslimTarihi)}` : ""}${fiyat ? ` · ${formatPara(siparis.tutar)} + KDV` : ""}`}
          eylem={yonet && ["ONAYDA", "ONAYLANDI"].includes(siparis.durum) && siparis.kalemler.every((k) => d(k.teslimAlinan).isZero()) && (
            <EylemFormu eylem={siparisIptal} onay={`${siparis.no} iptal edilsin mi? Talep yeniden teklif seçimine döner.`}><input type="hidden" name="siparisId" value={siparis.id} /><GonderButonu tur="hayalet" kucuk>Siparişi iptal et</GonderButonu></EylemFormu>
          )}>
          {siparis.aciklama && <div className="mb-3"><Uyari>{siparis.aciklama}</Uyari></div>}
          {siparis.durum === "ONAYDA" && <div className="mb-3"><Uyari tur="uyari">Sipariş onay bekliyor. Onaylanınca tedarikçiye iletilip teslim alınabilir.</Uyari></div>}
          <EylemFormu eylem={teslimAl} className="space-y-3">
            <input type="hidden" name="siparisId" value={siparis.id} />
            <Tablo>
              <thead><tr><th>Kalem</th><th className="text-right">Sipariş</th><th className="text-right">Gelen</th><th className="text-right">Kalan</th>{fiyat && <th className="text-right">Birim fiyat</th>}{["ONAYLANDI", "KISMI_TESLIM"].includes(siparis.durum) && <th className="w-32 text-right">Şimdi gelen</th>}</tr></thead>
              <tbody className="rakam">
                {siparis.kalemler.map((k) => {
                  const kalan = d(k.miktar).sub(k.teslimAlinan);
                  return (
                    <tr key={k.id}>
                      <td>{k.tanim}</td>
                      <td className="whitespace-nowrap text-right">{formatMiktar(k.miktar)} {BIRIM_ETIKET[k.birim]}</td>
                      <td className="text-right">{formatMiktar(k.teslimAlinan)}</td>
                      <td className={clsx("text-right", kalan.gt(0) ? "text-amber-700" : "text-emerald-700")}>{formatMiktar(kalan)}</td>
                      {fiyat && <td className="text-right">{formatPara(k.birimFiyat)}</td>}
                      {["ONAYLANDI", "KISMI_TESLIM"].includes(siparis.durum) && <td className="text-right">{kalan.gt(0) && <SayiGirdi name={`teslim_${k.id}`} placeholder={formatMiktar(kalan)} className="!min-h-9" aria-label={`${k.tanim} gelen miktar`} />}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </Tablo>
            {["ONAYLANDI", "KISMI_TESLIM"].includes(siparis.durum) && (
              <div className="grid gap-3 sm:grid-cols-4">
                <Alan etiket="İrsaliye no" zorunlu><Girdi name="irsaliyeNo" required /></Alan>
                <Alan etiket="Teslim tarihi"><Girdi type="date" name="tarih" defaultValue={new Date().toISOString().slice(0, 10)} /></Alan>
                <Alan etiket="Plaka"><Girdi name="plaka" /></Alan>
                <div className="flex items-end"><GonderButonu><PackageCheck className="size-4" /> Teslim al</GonderButonu></div>
              </div>
            )}
          </EylemFormu>
          {siparis.irsaliyeler.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3 text-sm">
              <div className="mb-1 text-xs font-semibold text-slate-500">Teslimatlar</div>
              <ul className="space-y-1">{siparis.irsaliyeler.map((i) => <li key={i.id}>İrs. <b>{i.irsaliyeNo}</b> · {tarihTR(i.tarih)}{i.plaka && ` · ${i.plaka}`} — {i.kalemler.map((k) => `${k.tanim}: ${formatMiktar(k.miktar)}`).join(", ")}</li>)}</ul>
            </div>
          )}
        </Kart>
      )}
    </>
  );
}
