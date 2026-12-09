import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { CheckCircle2, FileText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { ilerlemeFisiOlustur, ilerlemeFisiOnayla, imalatEkle, imalatSil } from "@/modules/imalat/actions";
import { butceKalemleri, kilitliMi, sahaAyarlari } from "@/modules/saha/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi, clsx } from "@/components/ui";
import { SilButonu } from "@/components/sil-butonu";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { BIRIM_ETIKET, BIRIMLER } from "@/lib/birim";
import { BELGE_DURUM, tarihTR } from "@/lib/etiket";
import { d, formatMiktar, formatYuzde } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "İmalat ve İlerleme" };

export default async function Imalat({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const sef = projeYetkisiVar(u, projeId, "saha:kilitli-duzenle");
  const [ayar, kalemler, kayitlar, taseronlar, kumulatif, fisler, sozKalemleri] = await Promise.all([
    sahaAyarlari(), butceKalemleri(projeId),
    prisma.imalatKaydi.findMany({ where: { projeId, tarih, deletedAt: null }, include: { taseron: { select: { unvan: true } }, ilerlemeFisi: true }, orderBy: { createdAt: "asc" } }),
    prisma.cari.findMany({ where: { tipler: { has: "TASERON" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.imalatKaydi.groupBy({ by: ["kesifKalemiId"], where: { projeId, deletedAt: null, kesifKalemiId: { not: null } }, _sum: { miktar: true } }),
    prisma.ilerlemeFisi.findMany({ where: { projeId }, include: { _count: { select: { imalatlar: { where: { deletedAt: null } } } } }, orderBy: { no: "desc" }, take: 10 }),
    prisma.sozlesmeKalemi.findMany({ where: { sozlesme: { projeId, durum: "ONAYLANDI", deletedAt: null, tip: { not: "ISVEREN" } } }, include: { sozlesme: { select: { no: true, cari: { select: { unvan: true } } } } }, orderBy: [{ sozlesmeId: "asc" }, { siraNo: "asc" }] }),
  ]);
  const kilitli = kilitliMi(tarih, ayar.sahaKilitGun) && !sef;
  const kum = new Map(kumulatif.map((k) => [k.kesifKalemiId, d(k._sum.miktar ?? 0)]));
  const ilerleme = kalemler.map((k) => ({ ...k, yapilan: kum.get(k.id) ?? d(0) })).filter((k) => !k.yapilan.isZero());
  const ayBas = `${tarihStr.slice(0, 7)}-01`;

  return (
    <>
      <SayfaBasligi eylem={<RaporLinki projeId={projeId} tur="imalat" tarih={tarihStr} />} ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>} baslik="İmalat ve İlerleme" aciklama="Günlük yapılan iş miktarı (örülen duvar m², kalıp m², sıva m²…). Taşeron hakedişi ve yeşil defter bu kayıtlardan beslenir." />
      <div className="mb-4"><TarihGezgini yol={`/projeler/${projeId}/imalat`} tarih={tarihStr} /></div>
      {kilitli && <div className="mb-4"><Uyari tur="uyari">{ayar.sahaKilitGun} günden eski kayıtlar kilitli.</Uyari></div>}
      {!kilitli && (
        <Kart className="mb-5" baslik="İmalat ekle">
          <EylemFormu eylem={imalatEkle} cevrimdisi={{ eylem: "imalatEkle", etiket: `İmalat ${tarihStr}` }} temizle={["miktar", "olcuAdet", "olcuEn", "olcuBoy", "olcuYukseklik", "mahal", "aciklama"]} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
            <Alan etiket="Keşif kalemi" className="sm:col-span-2 lg:col-span-3" ipucu={kalemler.length ? "Birim ve tanım kalemden gelir" : "Projede onaylı bütçe yok; tanım ve birim girin"}>
              <Secim name="kesifKalemiId"><option value="">— Kalemsiz imalat —</option>{kalemler.map((k) => <option key={k.id} value={k.id}>{k.ad} ({BIRIM_ETIKET[k.birim]})</option>)}</Secim>
            </Alan>
            {sozKalemleri.length > 0 && (
              <Alan etiket="Sözleşme kalemi (yeşil defter)" className="sm:col-span-2 lg:col-span-3" ipucu="Seçilirse kayıt taşeron hakedişine metraj olarak aktarılabilir">
                <Secim name="sozlesmeKalemiId"><option value="">—</option>{sozKalemleri.map((k) => <option key={k.id} value={k.id}>{k.sozlesme.no} · {k.sozlesme.cari.unvan} — {k.tanim} ({BIRIM_ETIKET[k.birim]})</option>)}</Secim>
              </Alan>
            )}
            <Alan etiket="Tanım (kalemsizse)"><Girdi name="tanim" /></Alan>
            <Alan etiket="Birim (kalemsizse)"><Secim name="birim"><option value="">—</option>{BIRIMLER.map((b) => <option key={b} value={b}>{BIRIM_ETIKET[b]}</option>)}</Secim></Alan>
            <Alan etiket="Taşeron"><Secim name="taseronCariId"><option value="">Kendi ekibimiz</option>{taseronlar.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim></Alan>
            <Alan etiket="Mahal" className="lg:col-span-2"><Girdi name="mahal" placeholder="A Blok 2. kat, 4 nolu daire" /></Alan>
            <Alan etiket="Miktar" ipucu="veya ölçüleri girin →"><SayiGirdi name="miktar" /></Alan>
            <Alan etiket="Adet"><SayiGirdi name="olcuAdet" /></Alan>
            <Alan etiket="En / Boy (m)"><div className="flex gap-1"><SayiGirdi name="olcuEn" placeholder="en" /><SayiGirdi name="olcuBoy" placeholder="boy" /></div></Alan>
            <Alan etiket="Yükseklik (m)"><SayiGirdi name="olcuYukseklik" /></Alan>
            <Alan etiket="Not" className="sm:col-span-2 lg:col-span-5"><Girdi name="aciklama" /></Alan>
            <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
          </EylemFormu>
        </Kart>
      )}
      <Kart className="mb-5" baslik="Bugünün imalatları" govdeSinifi="p-0 sm:p-0">
        {kayitlar.length === 0 ? <div className="p-4"><BosDurum baslik="Bu gün imalat kaydı yok" /></div> : (
          <Tablo>
            <thead><tr><th>İş</th><th>Mahal</th><th className="text-right">Miktar</th><th className="hidden md:table-cell">Ölçü</th><th>Fiş</th><th /></tr></thead>
            <tbody className="rakam">
              {kayitlar.map((k) => (
                <tr key={k.id}>
                  <td>{k.tanim}<div className="text-xs text-slate-500">{k.taseron?.unvan ?? "Kendi ekibimiz"}</div></td>
                  <td>{k.mahal ?? "—"}</td>
                  <td className="whitespace-nowrap text-right font-medium">{formatMiktar(k.miktar)} {BIRIM_ETIKET[k.birim]}</td>
                  <td className="hidden text-xs text-slate-500 md:table-cell">{[k.olcuAdet, k.olcuEn, k.olcuBoy, k.olcuYukseklik].filter((x) => x !== null).map((x) => formatMiktar(x)).join(" × ") || "—"}</td>
                  <td>{k.ilerlemeFisi ? <Rozet renk={BELGE_DURUM[k.ilerlemeFisi.durum].renk}>Fiş {k.ilerlemeFisi.no}</Rozet> : <span className="text-xs text-slate-400">—</span>}</td>
                  <td className="text-right">{!kilitli && k.ilerlemeFisi?.durum !== "ONAYLANDI" && <SilButonu eylem={imalatSil} id={k.id} onay="İmalat kaydı silinsin mi?" />}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Kart className="lg:col-span-2" baslik="Kalem bazında fiziksel ilerleme" aciklama="Bugüne kadar yapılan / keşif miktarı" govdeSinifi="p-0 sm:p-0">
          {ilerleme.length === 0 ? <div className="p-4"><BosDurum baslik="Keşif kalemine bağlı imalat yok" /></div> : (
            <Tablo>
              <thead><tr><th>Kalem</th><th className="text-right">Keşif</th><th className="text-right">Yapılan</th><th className="w-40">İlerleme</th></tr></thead>
              <tbody className="rakam">
                {ilerleme.map((k) => {
                  const y = d(k.miktar).isZero() ? d(0) : k.yapilan.div(k.miktar).mul(100);
                  return (
                    <tr key={k.id}>
                      <td>{k.ad}</td>
                      <td className="whitespace-nowrap text-right">{formatMiktar(k.miktar)} {BIRIM_ETIKET[k.birim]}</td>
                      <td className="whitespace-nowrap text-right">{formatMiktar(k.yapilan)}</td>
                      <td><div className="flex items-center gap-2"><div className="h-2 flex-1 rounded bg-slate-100"><div className={clsx("h-2 rounded", y.gt(100) ? "bg-red-500" : "bg-emerald-500")} style={{ width: `${Math.min(100, y.toNumber())}%` }} /></div><span className={clsx("w-14 text-right text-xs", y.gt(100) && "font-semibold text-red-600")}>{formatYuzde(y)}</span></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </Tablo>
          )}
        </Kart>
        <Kart baslik="İlerleme fişleri" eylem={!kilitli && (
          <Acilir ozet={<span className={butonSinifi("ikincil", true)}><FileText className="size-3.5" /> Fiş oluştur</span>}>
            <EylemFormu eylem={ilerlemeFisiOlustur} className="space-y-2">
              <input type="hidden" name="projeId" value={projeId} />
              <Alan etiket="Dönem başı"><Girdi type="date" name="donemBas" defaultValue={ayBas} /></Alan>
              <Alan etiket="Dönem sonu"><Girdi type="date" name="donemBit" defaultValue={tarihStr} /></Alan>
              <GonderButonu kucuk>Oluştur</GonderButonu>
            </EylemFormu>
          </Acilir>
        )}>
          {fisler.length === 0 ? <p className="text-sm text-slate-500">Henüz fiş yok. Fiş, seçilen dönemdeki fişlenmemiş imalatları toplar; şantiye şefi onaylayınca kayıtlar kilitlenir.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {fisler.map((f) => (
                <li key={f.id} className="flex items-center gap-2 py-2">
                  <span className="font-medium">Fiş {f.no}</span>
                  <span className="text-xs text-slate-500">{tarihTR(f.donemBas)} – {tarihTR(f.donemBit)} · {f._count.imalatlar} kayıt</span>
                  <span className="ml-auto"><Rozet renk={BELGE_DURUM[f.durum].renk}>{BELGE_DURUM[f.durum].ad}</Rozet></span>
                  {sef && f.durum !== "ONAYLANDI" && (
                    <EylemFormu eylem={ilerlemeFisiOnayla} onay={`Fiş ${f.no} onaylansın mı? İçindeki kayıtlar kilitlenir.`} mesajGizle>
                      <input type="hidden" name="id" value={f.id} />
                      <button className="rounded p-1 text-emerald-600 hover:bg-emerald-50" title="Onayla" aria-label={`Fiş ${f.no} onayla`}><CheckCircle2 className="size-4" /></button>
                    </EylemFormu>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Kart>
      </div>
    </>
  );
}
