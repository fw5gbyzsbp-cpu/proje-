import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import { planYenile, satisaCevir, satisIptal, satisTarihleri, tahsilatEkle, tahsilatSil } from "@/modules/satis/actions";
import { SATIS_DURUM, TAKSIT_DURUM, TAKSIT_TURU, satisDurumlari } from "@/modules/satis/service";
import { ayEkle } from "@/modules/satis/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";
import { hesapSecenekleri } from "../../finans/ortak";
import { m2 } from "../ortak";
import { PlanAlanlari } from "../ortak-plan";

export const metadata = { title: "Satış" };
const gunStr = (t: Date | null | undefined) => (t ? t.toISOString().slice(0, 10) : "");

export default async function SatisDetay({ params }: { params: Promise<{ satisId: string }> }) {
  const { satisId } = await params;
  const u = await oturumGerekli();
  const s = await prisma.bolumSatisi.findUnique({
    where: { id: satisId },
    include: {
      bolum: { include: { proje: { select: { id: true, ad: true } } } },
      cari: { select: { id: true, unvan: true, telefon: true, eposta: true, tcKimlikNo: true, vergiNo: true } },
      tahsilatlar: { include: { finansHareketi: { include: { bankaHesabi: { select: { ad: true } }, kasa: { select: { ad: true } } } } } },
    },
  });
  if (!s || !projeYetkisiVar(u, s.bolum.projeId, "satis:goruntule")) notFound();
  const yonet = projeYetkisiVar(u, s.bolum.projeId, "satis:yonet") && s.durum !== "IPTAL";
  const finans = yonet && projeYetkisiVar(u, s.bolum.projeId, "finans:yonet");
  const bugunT = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const ozet = (await satisDurumlari([s.id], bugunT)).get(s.id)!;
  const olusturan = await prisma.user.findUnique({ where: { id: s.olusturanId ?? "" }, select: { adSoyad: true } });
  const hesaplar = finans ? await hesapSecenekleri() : [];
  const tahsilatlar = [...s.tahsilatlar].sort((a, b) => b.finansHareketi.tarih.getTime() - a.finansHareketi.tarih.getTime());
  const rezSurdu = s.durum === "REZERVE" && s.rezervasyonBitis && s.rezervasyonBitis < bugunT;
  const oran = ozet.plan.gt(0) ? Number(ozet.tahsil.div(ozet.plan).mul(100).toFixed(1)) : 0;

  return (
    <>
      <SayfaBasligi
        ust={<><Link href={`/satis?proje=${s.bolum.projeId}`} className="hover:underline">Satış</Link> / {s.bolum.proje.ad} / <Link href={`/satis/bolum/${s.bolumId}`} className="hover:underline">{s.bolum.kod}</Link></>}
        baslik={<span className="inline-flex flex-wrap items-center gap-2">{s.no}<Rozet renk={SATIS_DURUM[s.durum].renk}>{SATIS_DURUM[s.durum].ad}</Rozet></span>}
        aciklama={`${s.cari.unvan}${s.cari.telefon ? ` · ${s.cari.telefon}` : ""} · ${tarihTR(s.tarih)} · brüt ${m2(s.bolum.brutM2)}`}
      />
      {s.durum === "IPTAL" && <div className="mb-5"><Uyari>{tarihTR(s.iptalTarihi)} tarihinde iptal edildi: {s.iptalNedeni}</Uyari></div>}
      {rezSurdu && <div className="mb-5"><Uyari>Rezervasyon süresi {tarihTR(s.rezervasyonBitis)} tarihinde doldu. Satışa çevirin veya iptal edin.</Uyari></div>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <Istatistik etiket="Satış tutarı (KDV dahil)" deger={formatPara(s.toplamTutar)} alt={`${formatPara(s.satisFiyati)} + %${Number(s.kdvOrani)} KDV`} />
        <Istatistik etiket="Tahsil edilen" deger={<span data-tahsil>{formatPara(ozet.tahsil)}</span>} alt={`%${oran.toLocaleString("tr-TR")}`} renk="yesil" />
        <Istatistik etiket="Kalan alacak" deger={<span data-kalan>{formatPara(ozet.kalan)}</span>} alt={ozet.sonraki ? `Sonraki vade ${tarihTR(ozet.sonraki.vadeTarihi)}` : "Tamamı tahsil edildi"} />
        <Istatistik etiket="Geciken" deger={<span data-geciken>{formatPara(ozet.geciken)}</span>} alt={`${ozet.gecikenAdet} taksit`} renk={ozet.geciken.gt(0) ? "kirmizi" : undefined} />
      </div>

      <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100" title={`%${oran} tahsil edildi`}><div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, oran)}%` }} /></div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem] [&>*]:min-w-0">
        <Kart baslik="Ödeme planı" aciklama="Tahsilatlar vade sırasıyla taksitlere dağıtılır." govdeSinifi="p-0 sm:p-0"
          eylem={yonet && (
            <Acilir ozet={<span className={butonSinifi("ikincil", true)}>Planı yeniden oluştur</span>}>
              <div className="fixed inset-x-3 top-20 z-30 max-h-[80vh] overflow-auto rounded-xl bg-white p-4 shadow-xl ring-1 ring-slate-200 sm:absolute sm:inset-x-auto sm:right-4 sm:top-auto sm:w-[40rem]">
                <EylemFormu eylem={planYenile} className="space-y-3" onay="Mevcut ödeme planı silinip yenisi oluşturulacak. Tahsilatlar korunur. Devam edilsin mi?">
                  <input type="hidden" name="id" value={s.id} />
                  <PlanAlanlari bugun={gunStr(s.tarih)} ilkVade={gunStr(ayEkle(s.tarih, 1))} />
                  <GonderButonu kucuk>Planı oluştur</GonderButonu>
                </EylemFormu>
              </div>
            </Acilir>
          )}>
          <Tablo>
            <thead><tr><th>#</th><th>Tür</th><th>Vade</th><th className="text-right">Tutar</th><th className="text-right">Ödenen</th><th className="text-right">Kalan</th><th>Durum</th></tr></thead>
            <tbody className="rakam">
              {ozet.satirlar.map((t) => (
                <tr key={t.id} data-taksit={t.durum} className={t.durum === "GECIKTI" ? "bg-red-50/60" : undefined}>
                  <td>{t.siraNo}</td><td className="whitespace-nowrap">{TAKSIT_TURU[t.tur]}</td><td className="whitespace-nowrap">{tarihTR(t.vadeTarihi)}</td>
                  <td className="text-right">{formatPara(t.tutar)}</td><td className="text-right">{t.odenen.gt(0) ? formatPara(t.odenen) : "—"}</td><td className="text-right">{t.kalan.gt(0) ? formatPara(t.kalan) : "—"}</td>
                  <td><Rozet renk={TAKSIT_DURUM[t.durum].renk}>{TAKSIT_DURUM[t.durum].ad}</Rozet></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td colSpan={3}>Toplam</td><td className="text-right">{formatPara(ozet.plan)}</td><td className="text-right">{formatPara(ozet.tahsil)}</td><td className="text-right">{formatPara(ozet.kalan)}</td><td /></tr></tfoot>
          </Tablo>
        </Kart>

        <div className="space-y-5">
          {finans && ozet.kalan.gt(0) && (
            <Kart baslik="Tahsilat gir" aciklama="Finans’ta tahsilat olarak da kaydedilir.">
              {hesaplar.length === 0 ? <Uyari>Önce Finans’ta banka hesabı veya kasa tanımlayın.</Uyari> : (
                <EylemFormu eylem={tahsilatEkle} sifirla className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                  <input type="hidden" name="id" value={s.id} />
                  <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={gunStr(bugunT)} max={gunStr(bugunT)} required /></Alan>
                  <Alan etiket="Tutar ₺" zorunlu><SayiGirdi name="tutar" defaultValue={ozet.sonraki ? ozet.sonraki.kalan.toFixed(2).replace(".", ",") : ""} required /></Alan>
                  <Alan etiket="Hesap / kasa"><Secim name="hesap">{hesaplar.map((h) => <option key={h.deger} value={h.deger}>{h.ad}</option>)}</Secim></Alan>
                  <Alan etiket="Dekont / makbuz no"><Girdi name="belgeNo" /></Alan>
                  <div className="col-span-2"><GonderButonu>Tahsilatı kaydet</GonderButonu></div>
                </EylemFormu>
              )}
            </Kart>
          )}

          <Kart baslik="Tahsilatlar" govdeSinifi="p-0 sm:p-0">
            {tahsilatlar.length === 0 ? <p className="p-4 text-sm text-slate-500">Henüz tahsilat yok.</p> : (
              <Tablo>
                <thead><tr><th>Tarih</th><th>Hesap</th><th className="text-right">Tutar</th>{finans && <th />}</tr></thead>
                <tbody className="rakam">
                  {tahsilatlar.map((t) => (
                    <tr key={t.id} data-tahsilat>
                      <td className="whitespace-nowrap">{tarihTR(t.finansHareketi.tarih)}</td>
                      <td className="text-xs">{t.finansHareketi.bankaHesabi?.ad ?? t.finansHareketi.kasa?.ad ?? "—"}{t.finansHareketi.belgeNo ? ` · ${t.finansHareketi.belgeNo}` : ""}</td>
                      <td className="text-right">{formatPara(t.finansHareketi.tutar)}</td>
                      {finans && <td className="text-right">{!t.finansHareketi.muhasebeyeAktarildi && <SilButonu eylem={tahsilatSil} id={t.id} onay="Tahsilat silinsin mi? Finans kaydı da silinir." />}</td>}
                    </tr>
                  ))}
                </tbody>
              </Tablo>
            )}
          </Kart>

          <Kart baslik="Alıcı">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-500">Ad / unvan</dt><dd>{s.cari.unvan}</dd>
              {s.cari.telefon && <><dt className="text-slate-500">Telefon</dt><dd><a href={`tel:${s.cari.telefon}`} className="hover:underline">{s.cari.telefon}</a></dd></>}
              {s.cari.eposta && <><dt className="text-slate-500">E-posta</dt><dd>{s.cari.eposta}</dd></>}
              {(s.cari.tcKimlikNo || s.cari.vergiNo) && <><dt className="text-slate-500">TC / VKN</dt><dd>{s.cari.tcKimlikNo ?? s.cari.vergiNo}</dd></>}
              <dt className="text-slate-500">Kaydeden</dt><dd>{olusturan?.adSoyad ?? "—"}</dd>
              {s.durum === "REZERVE" && <><dt className="text-slate-500">Rezervasyon bitişi</dt><dd>{tarihTR(s.rezervasyonBitis)}</dd></>}
            </dl>
          </Kart>

          {yonet && s.durum === "REZERVE" && (
            <Kart baslik="Satışa çevir">
              <EylemFormu eylem={satisaCevir} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={s.id} />
                <Alan etiket="Satış tarihi"><Girdi type="date" name="tarih" defaultValue={gunStr(bugunT)} /></Alan>
                <GonderButonu kucuk>Satışa çevir</GonderButonu>
              </EylemFormu>
            </Kart>
          )}

          {projeYetkisiVar(u, s.bolum.projeId, "satis:yonet") && s.durum === "SATILDI" && (
            <Kart baslik="Tapu ve teslim">
              <EylemFormu eylem={satisTarihleri} className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <input type="hidden" name="id" value={s.id} />
                <Alan etiket="Tapu devri"><Girdi type="date" name="tapuTarihi" defaultValue={gunStr(s.tapuTarihi)} /></Alan>
                <Alan etiket="Anahtar teslimi"><Girdi type="date" name="teslimTarihi" defaultValue={gunStr(s.teslimTarihi)} /></Alan>
                <div className="col-span-2"><Alan etiket="Not"><Girdi name="aciklama" defaultValue={s.aciklama ?? ""} /></Alan></div>
                <div className="col-span-2"><GonderButonu kucuk>Kaydet</GonderButonu></div>
              </EylemFormu>
            </Kart>
          )}

          {yonet && !s.tapuTarihi && (
            <Kart baslik={s.durum === "REZERVE" ? "Rezervasyonu iptal et" : "Satışı iptal et"}>
              <EylemFormu eylem={satisIptal} onay="İptal edilsin mi? Bölüm yeniden satışa açılır." className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={s.id} />
                <div className="min-w-0 flex-1"><Alan etiket="İptal nedeni"><Girdi name="neden" required placeholder="Alıcı vazgeçti" /></Alan></div>
                <GonderButonu kucuk tur="tehlike">İptal et</GonderButonu>
              </EylemFormu>
            </Kart>
          )}
        </div>
      </div>
    </>
  );
}
