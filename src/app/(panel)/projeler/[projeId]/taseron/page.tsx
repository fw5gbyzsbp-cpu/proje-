import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { TaseronKesintiTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { kesintiKaydet, kesintiSil, taseronIscilikKaydet, taseronIscilikSil } from "@/modules/taseron/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, BosDurum, Girdi, Kart, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari } from "@/components/ui";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "Taşeron Puantajı" };

const KESINTI: Record<TaseronKesintiTipi, string> = {
  YEMEK: "Yemek", KONAKLAMA: "Konaklama", ULASIM: "Ulaşım", ISG_CEZASI: "İSG cezası", IS_CEZASI: "İş / kalite cezası",
  MALZEME: "Verilen malzeme", EKIPMAN: "Kullandırılan ekipman", AVANS: "Avans", DIGER: "Diğer",
};

export default async function TaseronPuantaji({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const ayBas = new Date(Date.UTC(tarih.getUTCFullYear(), tarih.getUTCMonth(), 1));
  const [taseronlar, meslekler, iscilik, kesinti, ayIscilik, ayKesinti] = await Promise.all([
    prisma.cari.findMany({ where: { tipler: { has: "TASERON" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.meslek.findMany({ orderBy: { ad: "asc" } }),
    prisma.taseronIscilikPuantaji.findMany({ where: { projeId, tarih, deletedAt: null }, include: { taseron: { select: { unvan: true } }, meslek: true }, orderBy: { createdAt: "asc" } }),
    prisma.taseronKesintisi.findMany({ where: { projeId, tarih, deletedAt: null }, include: { taseron: { select: { unvan: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.taseronIscilikPuantaji.groupBy({ by: ["taseronCariId"], where: { projeId, deletedAt: null, tarih: { gte: ayBas, lte: tarih } }, _sum: { tutar: true, kisiSayisi: true } }),
    prisma.taseronKesintisi.groupBy({ by: ["taseronCariId"], where: { projeId, deletedAt: null, tarih: { gte: ayBas, lte: tarih } }, _sum: { tutar: true } }),
  ]);
  const ad = new Map(taseronlar.map((t) => [t.id, t.unvan]));
  const ozet = [...new Set([...ayIscilik.map((x) => x.taseronCariId), ...ayKesinti.map((x) => x.taseronCariId)])].map((id) => {
    const i = d(ayIscilik.find((x) => x.taseronCariId === id)?._sum.tutar ?? 0);
    const k = d(ayKesinti.find((x) => x.taseronCariId === id)?._sum.tutar ?? 0);
    return { id, unvan: ad.get(id) ?? "—", iscilik: i, kesinti: k, net: i.sub(k), adamGun: ayIscilik.find((x) => x.taseronCariId === id)?._sum.kisiSayisi ?? 0 };
  });
  const yol = `/projeler/${projeId}/taseron`;
  const taseronSecimi = (
    <Secim name="taseronCariId" required><option value="">— Taşeron seçin —</option>{taseronlar.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim>
  );

  return (
    <>
      <SayfaBasligi eylem={<RaporLinki projeId={projeId} tur="taseron" tarih={tarihStr} />}
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Taşeron Puantajları"
        aciklama="Adam-gün işçilik puantajı ve hakedişten düşülecek kesintiler. Taşeronun isimli işçileri Günlük Puantaj'da, makineleri Ekipman Puantajı'nda."
      />
      <div className="mb-4"><TarihGezgini yol={yol} tarih={tarihStr} /></div>
      {taseronlar.length === 0 && <div className="mb-4"><Uyari tur="uyari">Taşeron tanımlı değil. <Link href="/cariler" className="underline">Cariler</Link> sayfasında “Taşeron” tipli cari ekleyin.</Uyari></div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Kart baslik="İşçilik puantajı (adam-gün)" aciklama="Örn. “Usta Kaba İnşaat — Kalıpçı — 8 kişi — tam gün”">
          <EylemFormu eylem={taseronIscilikKaydet} cevrimdisi={{ eylem: "taseronIscilikKaydet", etiket: `Taşeron işçilik ${tarihStr}` }} sifirla className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
            <Alan etiket="Taşeron" zorunlu className="sm:col-span-2">{taseronSecimi}</Alan>
            <Alan etiket="Meslek / ekip"><Secim name="meslekId"><option value="">—</option>{meslekler.map((m) => <option key={m.id} value={m.id}>{m.ad}</option>)}</Secim></Alan>
            <Alan etiket="Kişi sayısı" zorunlu><SayiGirdi name="kisiSayisi" inputMode="numeric" required /></Alan>
            <Alan etiket="Gün"><Secim name="gunDegeri" defaultValue="1"><option value="1">Tam gün</option><option value="0.5">Yarım gün</option></Secim></Alan>
            <Alan etiket="Toplam fazla mesai (saat)" ipucu="Ekibin toplamı"><SayiGirdi name="fazlaMesaiSaat" /></Alan>
            <Alan etiket="Adam-gün fiyatı (₺)" zorunlu><SayiGirdi name="adamGunFiyati" required /></Alan>
            <Alan etiket="Mahal"><Girdi name="mahal" placeholder="B Blok 3. kat" /></Alan>
            <div className="flex items-end sm:col-span-2"><GonderButonu>Ekle</GonderButonu></div>
          </EylemFormu>
          {iscilik.length > 0 && (
            <Tablo className="mt-4">
              <thead><tr><th>Taşeron</th><th>Ekip</th><th className="text-right">Kişi × gün</th>{fiyat && <th className="text-right">Tutar</th>}<th /></tr></thead>
              <tbody className="rakam">
                {iscilik.map((k) => (
                  <tr key={k.id}>
                    <td>{k.taseron.unvan}{k.mahal && <div className="text-xs text-slate-500">{k.mahal}</div>}</td>
                    <td>{k.meslek?.ad ?? "—"}</td>
                    <td className="text-right">{k.kisiSayisi} × {formatMiktar(k.gunDegeri)}{Number(k.fazlaMesaiSaat) ? ` + ${formatMiktar(k.fazlaMesaiSaat)} sa` : ""}</td>
                    {fiyat && <td className="text-right">{formatPara(k.tutar)}</td>}
                    <td className="text-right"><EylemFormu eylem={taseronIscilikSil} onay="Kayıt silinsin mi?" mesajGizle><input type="hidden" name="id" value={k.id} /><button className="rounded p-1.5 hover:bg-slate-100" aria-label="Sil"><Trash2 className="size-3.5 text-red-600" /></button></EylemFormu></td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>

        <Kart baslik="Kesinti puantajı" aciklama="Yemek, konaklama, ceza, verilen malzeme… ilk taşeron hakedişinden düşülür.">
          <EylemFormu eylem={kesintiKaydet} cevrimdisi={{ eylem: "kesintiKaydet", etiket: `Taşeron kesinti ${tarihStr}` }} sifirla className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
            <Alan etiket="Taşeron" zorunlu className="sm:col-span-2">{taseronSecimi}</Alan>
            <Alan etiket="Kesinti türü"><Secim name="tip">{Object.entries(KESINTI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
            <Alan etiket="Açıklama" zorunlu><Girdi name="aciklama" placeholder="Öğle yemeği 12 kişi" required /></Alan>
            <Alan etiket="Miktar"><SayiGirdi name="miktar" placeholder="1" /></Alan>
            <Alan etiket="Birim fiyat (₺)" zorunlu><SayiGirdi name="birimFiyat" required /></Alan>
            <div className="flex items-end sm:col-span-2"><GonderButonu>Kesinti ekle</GonderButonu></div>
          </EylemFormu>
          {kesinti.length > 0 && (
            <Tablo className="mt-4">
              <thead><tr><th>Taşeron</th><th>Kesinti</th>{fiyat && <th className="text-right">Tutar</th>}<th /></tr></thead>
              <tbody className="rakam">
                {kesinti.map((k) => (
                  <tr key={k.id}>
                    <td>{k.taseron.unvan}</td>
                    <td>{KESINTI[k.tip]} · {k.aciklama}{Number(k.miktar) !== 1 && <span className="text-xs text-slate-500"> ({formatMiktar(k.miktar)} × {formatPara(k.birimFiyat)})</span>}</td>
                    {fiyat && <td className="text-right text-red-600">−{formatPara(k.tutar)}</td>}
                    <td className="text-right"><EylemFormu eylem={kesintiSil} onay="Kesinti silinsin mi?" mesajGizle><input type="hidden" name="id" value={k.id} /><button className="rounded p-1.5 hover:bg-slate-100" aria-label="Sil"><Trash2 className="size-3.5 text-red-600" /></button></EylemFormu></td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>
      </div>

      {fiyat && (
        <Kart className="mt-5" baslik="Bu ay taşeron özeti" aciklama={`Ayın başından ${tarih.toLocaleDateString("tr-TR", { timeZone: "UTC" })} tarihine kadar · hakedişe esas ön bilgi`} govdeSinifi="p-0 sm:p-0">
          {ozet.length === 0 ? <div className="p-4"><BosDurum baslik="Bu ay taşeron kaydı yok" /></div> : (
            <Tablo>
              <thead><tr><th>Taşeron</th><th className="text-right">Toplam kişi-gün kaydı</th><th className="text-right">İşçilik</th><th className="text-right">Kesinti</th><th className="text-right">Net</th></tr></thead>
              <tbody className="rakam">
                {ozet.map((o) => <tr key={o.id}><td>{o.unvan}</td><td className="text-right">{o.adamGun}</td><td className="text-right">{formatPara(o.iscilik)}</td><td className="text-right text-red-600">−{formatPara(o.kesinti)}</td><td className="text-right font-semibold">{formatPara(o.net)}</td></tr>)}
              </tbody>
            </Tablo>
          )}
        </Kart>
      )}
    </>
  );
}
