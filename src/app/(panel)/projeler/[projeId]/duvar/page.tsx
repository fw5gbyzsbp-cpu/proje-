import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { duvarEkle, duvarMalzemesiEkle, duvarSil } from "@/modules/malzemegiris/actions";
import { kilitliMi, sahaAyarlari } from "@/modules/saha/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { SilButonu } from "@/components/sil-butonu";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "Bims / Tuğla Girişi" };

export default async function Duvar({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const [ayar, sirket, kayitlar, malzemeler, tedarikciler, son, toplamlar] = await Promise.all([
    sahaAyarlari(), prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
    prisma.duvarMalzemeGirisi.findMany({ where: { projeId, tarih, deletedAt: null }, include: { malzeme: true, tedarikci: { select: { unvan: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.malzeme.findMany({ where: { aktif: true, grup: { ad: "Duvar Malzemeleri" } }, orderBy: { ad: "asc" } }),
    prisma.cari.findMany({ where: { tipler: { has: "TEDARIKCI" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.duvarMalzemeGirisi.findFirst({ where: { projeId, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    prisma.duvarMalzemeGirisi.groupBy({ by: ["malzemeId"], where: { projeId, deletedAt: null }, _sum: { adet: true } }),
  ]);
  const kilitli = kilitliMi(tarih, ayar.sahaKilitGun) && !projeYetkisiVar(u, projeId, "saha:kilitli-duzenle");
  const mad = new Map(malzemeler.map((m) => [m.id, m]));
  const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));

  return (
    <>
      <SayfaBasligi eylem={<RaporLinki projeId={projeId} tur="duvar" tarih={tarihStr} />} ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>} baslik="Bims / Tuğla Girişi" aciklama="Palet girilirse adet malzeme kartındaki palet içeriğinden hesaplanır. Örülen duvar m²'si İmalat ekranından girilir." />
      <div className="mb-4"><TarihGezgini yol={`/projeler/${projeId}/duvar`} tarih={tarihStr} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Gelen araç" deger={kayitlar.length} />
        <Istatistik etiket="Bugün gelen" deger={`${formatMiktar(kayitlar.reduce((t, k) => t.add(k.paletAdedi ?? 0), d(0)))} palet`} alt={`${formatMiktar(kayitlar.reduce((t, k) => t.add(k.adet), d(0)))} adet`} />
        {fiyat && <Istatistik etiket="Günün maliyeti" deger={formatPara(kayitlar.reduce((t, k) => t.add(k.tutar), d(0)))} alt="KDV hariç" />}
      </div>
      {kilitli && <div className="mb-4"><Uyari tur="uyari">{ayar.sahaKilitGun} günden eski kayıtlar kilitli.</Uyari></div>}
      {!kilitli && (
        <Kart className="mb-5" baslik="Giriş ekle" eylem={
          <Acilir ozet={<span className={butonSinifi("hayalet", true)}><Plus className="size-3.5" /> Yeni malzeme tipi</span>}>
            <EylemFormu eylem={duvarMalzemesiEkle} sifirla className="flex flex-wrap items-end gap-2">
              <Alan etiket="Ad"><Girdi name="ad" placeholder="Bims 25'lik" required /></Alan>
              <Alan etiket="Palet içeriği (adet)"><SayiGirdi name="paletIcerigi" className="w-28" /></Alan>
              <Alan etiket="m² başına adet"><SayiGirdi name="m2BasinaAdet" className="w-28" /></Alan>
              <GonderButonu kucuk>Ekle</GonderButonu>
            </EylemFormu>
          </Acilir>
        }>
          {malzemeler.length === 0 ? <Uyari>Önce sağ üstten bir malzeme tipi ekleyin (ör. Bims 19&apos;luk, palet 120 adet).</Uyari> : (
            <EylemFormu eylem={duvarEkle} cevrimdisi={{ eylem: "duvarEkle", etiket: `Bims/tuğla girişi ${tarihStr}` }} temizle={["irsaliyeNo", "plaka", "paletAdedi", "adet"]} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
              <Alan etiket="Malzeme" zorunlu className="lg:col-span-2"><Secim name="malzemeId" defaultValue={v(son?.malzemeId)} required><option value="">—</option>{malzemeler.map((m) => <option key={m.id} value={m.id}>{m.ad}{m.paletIcerigi ? ` (palet ${formatMiktar(m.paletIcerigi)} ad.)` : ""}</option>)}</Secim></Alan>
              <Alan etiket="Palet"><SayiGirdi name="paletAdedi" /></Alan>
              <Alan etiket="Adet" ipucu="Boşsa paletten hesaplanır"><SayiGirdi name="adet" /></Alan>
              <Alan etiket="İrsaliye no"><Girdi name="irsaliyeNo" /></Alan>
              <Alan etiket="Plaka"><Girdi name="plaka" /></Alan>
              <Alan etiket="Tedarikçi" className="lg:col-span-2"><Secim name="tedarikciId" defaultValue={v(son?.tedarikciId)}><option value="">—</option>{tedarikciler.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim></Alan>
              <Alan etiket="Fiyat birimi"><Secim name="birim" defaultValue={son?.birim === "PALET" ? "PALET" : "ADET"}><option value="ADET">Adet fiyatı</option><option value="PALET">Palet fiyatı</option></Secim></Alan>
              <Alan etiket="Birim fiyat (₺)" zorunlu><SayiGirdi name="birimFiyat" defaultValue={v(son?.birimFiyat)} required /></Alan>
              <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={v(son?.kdvOrani ?? sirket?.varsayilanKdv ?? 20)} /></Alan>
              <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
            </EylemFormu>
          )}
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {kayitlar.length === 0 ? <div className="p-4"><BosDurum baslik="Bu gün giriş yok" /></div> : (
          <Tablo>
            <thead><tr><th>Malzeme</th><th className="text-right">Palet</th><th className="text-right">Adet</th><th className="hidden md:table-cell">İrsaliye</th>{fiyat && <><th className="text-right">Birim fiyat</th><th className="text-right">KDV hariç</th></>}<th /></tr></thead>
            <tbody className="rakam">
              {kayitlar.map((k) => (
                <tr key={k.id}>
                  <td>{k.malzeme.ad}<div className="text-xs text-slate-500">{k.tedarikci?.unvan}</div></td>
                  <td className="text-right">{k.paletAdedi ? formatMiktar(k.paletAdedi) : "—"}</td>
                  <td className="text-right font-medium">{formatMiktar(k.adet)}</td>
                  <td className="hidden md:table-cell">{[k.irsaliyeNo, k.plaka].filter(Boolean).join(" · ") || "—"}</td>
                  {fiyat && <><td className="text-right">{formatPara(k.birimFiyat)} / {k.birim === "PALET" ? "palet" : "adet"}</td><td className="text-right">{formatPara(k.tutar)}</td></>}
                  <td className="text-right">{!kilitli && <SilButonu eylem={duvarSil} id={k.id} onay="Giriş silinsin mi?" />}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
      {toplamlar.length > 0 && (
        <Kart className="mt-5" baslik="Projeye gelen toplam">
          <div className="flex flex-wrap gap-2 text-sm">{toplamlar.map((t) => {
            const m = mad.get(t.malzemeId);
            const adet = d(t._sum.adet ?? 0);
            return <span key={t.malzemeId} className="rakam rounded-lg bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200">{m?.ad}: <b>{formatMiktar(adet)} adet</b>{m?.m2BasinaAdet ? ` ≈ ${formatMiktar(adet.div(m.m2BasinaAdet).toDecimalPlaces(1))} m² duvar` : ""}</span>;
          })}</div>
        </Kart>
      )}
    </>
  );
}
