import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { demirEkle, demirSil } from "@/modules/malzemegiris/actions";
import { DEMIR_CAPLARI } from "@/modules/malzemegiris/hesap";
import { kilitliMi, sahaAyarlari } from "@/modules/saha/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, BosDurum, Girdi, Istatistik, Kart, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari } from "@/components/ui";
import { SilButonu } from "@/components/sil-butonu";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "Demir Girişi" };

export default async function Demir({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const [ayar, sirket, kayitlar, tedarikciler, son, projeToplam] = await Promise.all([
    sahaAyarlari(), prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
    prisma.demirGirisi.findMany({ where: { projeId, tarih, deletedAt: null }, include: { kalemler: { orderBy: { cap: "asc" } }, tedarikci: { select: { unvan: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.cari.findMany({ where: { tipler: { has: "TEDARIKCI" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.demirGirisi.findFirst({ where: { projeId, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    prisma.demirGirisKalemi.groupBy({ by: ["cap"], where: { demirGirisi: { projeId, deletedAt: null } }, _sum: { miktarKg: true }, orderBy: { cap: "asc" } }),
  ]);
  const kilitli = kilitliMi(tarih, ayar.sahaKilitGun) && !projeYetkisiVar(u, projeId, "saha:kilitli-duzenle");
  const gunKg = kayitlar.reduce((t, k) => t.add(k.toplamKg), d(0));
  const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));

  return (
    <>
      <SayfaBasligi eylem={<RaporLinki projeId={projeId} tur="demir" tarih={tarihStr} />} ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>} baslik="Demir Girişi" aciklama="İrsaliye başına çap bazında kg. Fiyat ton üzerinden." />
      <div className="mb-4"><TarihGezgini yol={`/projeler/${projeId}/demir`} tarih={tarihStr} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Gelen irsaliye" deger={kayitlar.length} />
        <Istatistik etiket="Bugün gelen" deger={`${formatMiktar(gunKg.div(1000))} ton`} />
        <Istatistik etiket="Projeye toplam gelen" deger={`${formatMiktar(projeToplam.reduce((t, c) => t.add(c._sum.miktarKg ?? 0), d(0)).div(1000))} ton`} />
        {fiyat && <Istatistik etiket="Günün demir maliyeti" deger={formatPara(kayitlar.reduce((t, k) => t.add(k.tutar), d(0)))} alt="KDV hariç" />}
      </div>
      {kilitli && <div className="mb-4"><Uyari tur="uyari">{ayar.sahaKilitGun} günden eski kayıtlar kilitli.</Uyari></div>}
      {!kilitli && (
        <Kart className="mb-5" baslik="İrsaliye ekle">
          <EylemFormu eylem={demirEkle} cevrimdisi={{ eylem: "demirEkle", etiket: `Demir girişi ${tarihStr}` }} sifirla className="space-y-4">
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Alan etiket="İrsaliye no" zorunlu><Girdi name="irsaliyeNo" required /></Alan>
              <Alan etiket="Plaka"><Girdi name="plaka" /></Alan>
              <Alan etiket="Tedarikçi" className="lg:col-span-2"><Secim name="tedarikciId" defaultValue={v(son?.tedarikciId)}><option value="">—</option>{tedarikciler.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim></Alan>
              <Alan etiket="Ton fiyatı (₺)" zorunlu><SayiGirdi name="tonFiyati" defaultValue={v(son?.birimFiyat)} required /></Alan>
              <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={v(son?.kdvOrani ?? sirket?.varsayilanKdv ?? 20)} /></Alan>
            </div>
            <fieldset className="rounded-lg bg-slate-50 p-3">
              <legend className="px-1 text-xs font-semibold text-slate-600">Çap bazında miktar (kg)</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-11">
                {DEMIR_CAPLARI.map((c) => <Alan key={c} etiket={`Ø${c}`}><SayiGirdi name={`kg_${c}`} placeholder="0" /></Alan>)}
              </div>
            </fieldset>
            <GonderButonu>Kaydet</GonderButonu>
          </EylemFormu>
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {kayitlar.length === 0 ? <div className="p-4"><BosDurum baslik="Bu gün demir girişi yok" /></div> : (
          <Tablo>
            <thead><tr><th>İrsaliye</th><th>Çaplar</th><th className="text-right">Toplam</th>{fiyat && <th className="text-right">KDV hariç</th>}<th /></tr></thead>
            <tbody className="rakam">
              {kayitlar.map((k) => (
                <tr key={k.id}>
                  <td>{k.irsaliyeNo}<div className="text-xs text-slate-500">{[k.plaka, k.tedarikci?.unvan].filter(Boolean).join(" · ")}</div></td>
                  <td className="text-xs">{k.kalemler.map((c) => `Ø${c.cap}: ${formatMiktar(c.miktarKg)} kg`).join(" · ")}</td>
                  <td className="whitespace-nowrap text-right font-medium">{formatMiktar(d(k.toplamKg).div(1000))} t</td>
                  {fiyat && <td className="text-right">{formatPara(k.tutar)}</td>}
                  <td className="text-right">{!kilitli && <SilButonu eylem={demirSil} id={k.id} onay={`İrsaliye ${k.irsaliyeNo} silinsin mi?`} />}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
      {projeToplam.length > 0 && (
        <Kart className="mt-5" baslik="Projeye gelen demir (çap bazında)">
          <div className="flex flex-wrap gap-2 text-sm">{projeToplam.map((c) => <span key={c.cap} className="rakam rounded-lg bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200">Ø{c.cap}: <b>{formatMiktar(d(c._sum.miktarKg ?? 0).div(1000))} t</b></span>)}</div>
        </Kart>
      )}
    </>
  );
}
