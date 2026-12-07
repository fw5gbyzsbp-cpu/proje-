import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { Truck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { betonEkle, betonSil } from "@/modules/malzemegiris/actions";
import { butceKalemleri, kilitliMi, sahaAyarlari } from "@/modules/saha/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, BosDurum, Girdi, Istatistik, Kart, Onay, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari } from "@/components/ui";
import { SilButonu } from "@/components/sil-butonu";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "Beton Girişi" };
const SINIFLAR = ["C16", "C20", "C25", "C30", "C35", "C40", "C45", "C50"];

export default async function Beton({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const [ayar, sirket, kayitlar, tedarikciler, kalemler, son] = await Promise.all([
    sahaAyarlari(), prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
    prisma.betonGirisi.findMany({ where: { projeId, tarih, deletedAt: null }, include: { tedarikci: { select: { unvan: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.cari.findMany({ where: { tipler: { has: "TEDARIKCI" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    butceKalemleri(projeId),
    prisma.betonGirisi.findFirst({ where: { projeId, deletedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const kilitli = kilitliMi(tarih, ayar.sahaKilitGun) && !projeYetkisiVar(u, projeId, "saha:kilitli-duzenle");
  // Mahal + sınıf bazında özet
  const ozet = new Map<string, { mikser: number; m3: ReturnType<typeof d> }>();
  for (const k of kayitlar) {
    const a = `${k.dokumMahalli} · ${k.betonSinifi}`;
    const o = ozet.get(a) ?? { mikser: 0, m3: d(0) };
    ozet.set(a, { mikser: o.mikser + 1, m3: o.m3.add(k.miktarM3) });
  }
  const toplamM3 = kayitlar.reduce((t, k) => t.add(k.miktarM3), d(0));
  const yol = `/projeler/${projeId}/beton`;
  const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));

  return (
    <>
      <SayfaBasligi eylem={<RaporLinki projeId={projeId} tur="beton" tarih={tarihStr} />} ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>} baslik="Beton Girişi" aciklama="Her transmikser (irsaliye) bir satır. Aynı dökümün sonraki mikseri için yalnızca irsaliye, plaka ve m³ değişir." />
      <div className="mb-4"><TarihGezgini yol={yol} tarih={tarihStr} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Gelen mikser" deger={kayitlar.length} />
        <Istatistik etiket="Dökülen beton" deger={`${formatMiktar(toplamM3)} m³`} />
        <Istatistik etiket="Numune alınan" deger={kayitlar.filter((k) => k.numuneAlindi).length} />
        {fiyat && <Istatistik etiket="Günün beton maliyeti" deger={formatPara(kayitlar.reduce((t, k) => t.add(k.tutar), d(0)))} alt="KDV hariç" />}
      </div>
      {kilitli && <div className="mb-4"><Uyari tur="uyari">{ayar.sahaKilitGun} günden eski kayıtlar kilitli.</Uyari></div>}
      {!kilitli && (
        <Kart className="mb-5" baslik={<span className="inline-flex items-center gap-2"><Truck className="size-4" /> Mikser ekle</span>}>
          <EylemFormu eylem={betonEkle} cevrimdisi={{ eylem: "betonEkle", etiket: `Beton mikseri ${tarihStr}` }} temizle={["irsaliyeNo", "plaka", "miktarM3", "saat"]} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
            <Alan etiket="İrsaliye no" zorunlu><Girdi name="irsaliyeNo" required autoComplete="off" /></Alan>
            <Alan etiket="Plaka"><Girdi name="plaka" autoComplete="off" /></Alan>
            <Alan etiket="Miktar (m³)" zorunlu><SayiGirdi name="miktarM3" required placeholder="9,5" /></Alan>
            <Alan etiket="Saat"><Girdi name="saat" type="time" /></Alan>
            <Alan etiket="Beton sınıfı" zorunlu><Girdi name="betonSinifi" list="siniflar" defaultValue={v(son?.betonSinifi) || "C30"} required /></Alan>
            <Alan etiket="Katkı"><Girdi name="katki" placeholder="Antifriz…" defaultValue={v(son?.katki)} /></Alan>
            <Alan etiket="Döküm mahalli" zorunlu className="sm:col-span-2"><Girdi name="dokumMahalli" placeholder="B Blok 3. kat döşeme" defaultValue={v(son?.dokumMahalli)} required /></Alan>
            <Alan etiket="Tedarikçi"><Secim name="tedarikciId" defaultValue={v(son?.tedarikciId)}><option value="">—</option>{tedarikciler.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim></Alan>
            <Alan etiket="m³ birim fiyatı (₺)" zorunlu><SayiGirdi name="birimFiyat" defaultValue={v(son?.birimFiyat)} required /></Alan>
            <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={v(son?.kdvOrani ?? sirket?.varsayilanKdv ?? 20)} /></Alan>
            {kalemler.length > 0 && <Alan etiket="Keşif kalemi"><Secim name="kesifKalemiId" defaultValue={v(son?.kesifKalemiId)}><option value="">—</option>{kalemler.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}</Secim></Alan>}
            <div className="flex flex-wrap items-end gap-4 sm:col-span-2"><Onay name="pompaKullanildi" etiket="Pompa" defaultChecked={son?.pompaKullanildi} /><Onay name="numuneAlindi" etiket="Numune alındı" /></div>
            <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
            <datalist id="siniflar">{SINIFLAR.map((s) => <option key={s} value={s} />)}</datalist>
          </EylemFormu>
        </Kart>
      )}
      {ozet.size > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">{[...ozet].map(([k, o]) => <span key={k} className="rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200"><b>{k}</b>: {o.mikser} mikser · {formatMiktar(o.m3)} m³</span>)}</div>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {kayitlar.length === 0 ? <div className="p-4"><BosDurum baslik="Bu gün beton girişi yok" /></div> : (
          <Tablo>
            <thead><tr><th>#</th><th>İrsaliye / plaka</th><th>Sınıf</th><th className="text-right">m³</th><th>Mahal</th><th className="hidden md:table-cell">Tedarikçi</th>{fiyat && <><th className="text-right">KDV hariç</th><th className="text-right">KDV dahil</th></>}<th /></tr></thead>
            <tbody className="rakam">
              {kayitlar.map((k, i) => (
                <tr key={k.id}>
                  <td className="text-xs text-slate-500">{i + 1}{k.saat && <div>{k.saat}</div>}</td>
                  <td>{k.irsaliyeNo}<div className="text-xs text-slate-500">{k.plaka}{k.pompaKullanildi ? " · pompa" : ""}{k.numuneAlindi ? " · numune" : ""}</div></td>
                  <td>{k.betonSinifi}{k.katki && <div className="text-xs text-slate-500">{k.katki}</div>}</td>
                  <td className="text-right font-medium">{formatMiktar(k.miktarM3)}</td>
                  <td>{k.dokumMahalli}</td>
                  <td className="hidden md:table-cell">{k.tedarikci?.unvan ?? "—"}</td>
                  {fiyat && <><td className="text-right">{formatPara(k.tutar)}</td><td className="text-right text-slate-500">{formatPara(k.toplamTutar)}<div className="text-[11px]">KDV %{formatMiktar(k.kdvOrani)}</div></td></>}
                  <td className="text-right">{!kilitli && <SilButonu eylem={betonSil} id={k.id} onay={`İrsaliye ${k.irsaliyeNo} silinsin mi?`} />}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}
