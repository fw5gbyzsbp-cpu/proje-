import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, RefreshCw, Upload } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { excelUygula, excelYukle } from "@/modules/iceaktar/actions";
import { KLASOR } from "@/modules/iceaktar/sabitler";
import { ayarlariOku, dosyaCozumle, mukerrerIsaretle } from "@/modules/iceaktar/service";
import { ALANLAR, TUR_AD, ZORUNLU, type Tur } from "@/modules/iceaktar/eslestirme";
import { dosyaOku } from "@/modules/dokuman/depo";
import { EylemFormu, GonderButonu } from "@/components/form";
import { BosDurum, Girdi, Kart, Rozet, SayfaBasligi, Uyari, butonSinifi, clsx } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Excel'den İçe Aktar" };

export default async function IceAktar({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { projeId } = await params;
  const q = await searchParams;
  const { proje } = await projeSayfasi(projeId, "saha:kilitli-duzenle");
  const ust = <><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>;
  const gecmis = await prisma.dosya.findMany({ where: { projeId, klasor: KLASOR, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 8 });

  const yukleme = (
    <Kart className="mb-5" baslik="1. Excel dosyasını yükleyin" aciklama="Beton, demir ve bims/tuğla takip tablolarınız. Bir dosyada birden çok sayfa olabilir; her sayfanın türü başlıklardan otomatik anlaşılır.">
      <EylemFormu eylem={excelYukle} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="projeId" value={projeId} />
        <Girdi type="file" name="dosya" accept=".xlsx" required className="max-w-md file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1" />
        <GonderButonu><Upload className="size-4" /> Yükle ve önizle</GonderButonu>
      </EylemFormu>
      {gecmis.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3 text-sm">
          <div className="mb-1 text-xs font-semibold text-slate-500">Son yüklenenler</div>
          <ul className="space-y-1">{gecmis.map((g) => <li key={g.id}><Link href={`?dosya=${g.id}`} className="text-marka-700 hover:underline">{g.ad}</Link> <span className="text-xs text-slate-500">· {zamanTR(g.createdAt)} · {g.aciklama}</span></li>)}</ul>
        </div>
      )}
    </Kart>
  );

  if (!q.dosya) return <><SayfaBasligi ust={ust} baslik="Excel'den İçe Aktar" aciklama="Daha önce Excel'de tuttuğunuz kayıtları programa aktarın." />{yukleme}</>;

  const dosya = await prisma.dosya.findFirst({ where: { id: q.dosya, projeId, klasor: KLASOR } }).catch(() => null);
  if (!dosya) return <><SayfaBasligi ust={ust} baslik="Excel'den İçe Aktar" /><Uyari tur="hata">Dosya bulunamadı.</Uyari>{yukleme}</>;
  const ayar = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const sayfalar = await dosyaCozumle(await dosyaOku(dosya.depolamaYolu), ayarlariOku((k) => q[k]), String(ayar?.varsayilanKdv ?? 20));
  await mukerrerIsaretle(projeId, sayfalar);
  const gizliAyarlar = sayfalar.flatMap((s) => [
    <input key={`t${s.indeks}`} type="hidden" name={`tur_${s.indeks}`} value={s.ayar.tur} />,
    <input key={`c${s.indeks}`} type="hidden" name={`capBirim_${s.indeks}`} value={s.ayar.capBirim} />,
    ...s.ayar.kolonlar.map((k, j) => <input key={`k${s.indeks}_${j}`} type="hidden" name={`k_${s.indeks}_${j}`} value={k ?? ""} />),
  ]);
  const toplam = sayfalar.reduce((t, s) => ({ gecerli: t.gecerli + s.kayitlar.filter((k) => !k.hata && !k.mukerrer).length, hatali: t.hatali + s.kayitlar.filter((k) => k.hata && !k.mukerrer).length, mukerrer: t.mukerrer + s.kayitlar.filter((k) => k.mukerrer).length }), { gecerli: 0, hatali: 0, mukerrer: 0 });

  return (
    <>
      <SayfaBasligi ust={ust} baslik="Excel'den İçe Aktar" aciklama={<span className="inline-flex items-center gap-1"><FileSpreadsheet className="size-4" /> {dosya.ad}</span>} eylem={<Link href="?" className={butonSinifi("hayalet")}>Başka dosya</Link>} />
      <Uyari>Sistem başlıkları otomatik eşledi. <b>Kontrol edin:</b> yanlış eşlenen sütunu açılır listeden değiştirip <b>“Önizlemeyi güncelle”</b>ye basın. Hatalı ve mükerrer (aynı irsaliye zaten kayıtlı) satırlar atlanır.</Uyari>

      <form className="mt-5 space-y-5">
        <input type="hidden" name="dosya" value={dosya.id} />
        {sayfalar.length === 0 && <Kart><BosDurum baslik="Dosyada veri içeren sayfa bulunamadı" /></Kart>}
        {sayfalar.map((s) => {
          const tur = s.ayar.tur;
          const gecerli = s.kayitlar.filter((k) => !k.hata && !k.mukerrer).length;
          const eksikZorunlu = tur === "atla" ? [] : ZORUNLU[tur].filter((z) => !s.ayar.kolonlar.includes(z));
          const capVar = tur === "demir" && s.ayar.kolonlar.some((k) => k?.startsWith("cap_"));
          return (
            <Kart key={s.indeks} data-sayfa={s.ad} baslik={<span className="inline-flex flex-wrap items-center gap-2">Sayfa: {s.ad} {s.tahmin ? <Rozet renk="mavi">Otomatik: {TUR_AD[s.tahmin]}</Rozet> : <Rozet>Tür anlaşılamadı</Rozet>}</span>}
              aciklama={`Başlık satırı: ${s.baslikSatiri} · ${s.kayitlar.length} veri satırı`}>
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <input type="hidden" name={`onceki_${s.indeks}`} value={tur} />
                <label className="text-xs text-slate-600">Bu sayfa ne?
                  <select name={`tur_${s.indeks}`} defaultValue={tur} className="mt-1 block min-h-10 rounded-lg px-2 text-sm ring-1 ring-slate-300">
                    {(Object.keys(TUR_AD) as (Tur | "atla")[]).map((t) => <option key={t} value={t}>{TUR_AD[t]}</option>)}
                  </select>
                </label>
                {capVar && (
                  <label className="text-xs text-slate-600">Çap sütunlarındaki miktar
                    <select name={`capBirim_${s.indeks}`} defaultValue={s.ayar.capBirim} className="mt-1 block min-h-10 rounded-lg px-2 text-sm ring-1 ring-slate-300"><option value="kg">kg</option><option value="ton">ton</option></select>
                  </label>
                )}
                {tur !== "atla" && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded bg-emerald-50 px-2 py-1 text-emerald-800" data-gecerli={gecerli}>{gecerli} aktarılacak</span>
                    <span className="rounded bg-red-50 px-2 py-1 text-red-700">{s.kayitlar.filter((k) => k.hata && !k.mukerrer).length} hatalı</span>
                    <span className="rounded bg-slate-100 px-2 py-1 text-slate-700" data-mukerrer={s.kayitlar.filter((k) => k.mukerrer).length}>{s.kayitlar.filter((k) => k.mukerrer).length} mükerrer</span>
                  </div>
                )}
              </div>
              {tur !== "atla" && (
                <>
                  {eksikZorunlu.length > 0 && <div className="mb-3"><Uyari tur="hata">Zorunlu alan eşlenmedi: {eksikZorunlu.map((z) => ALANLAR[tur][z]).join(", ")}. İlgili sütunu aşağıdan seçin.</Uyari></div>}
                  <div className="mb-4 overflow-x-auto">
                    <table className="min-w-full text-xs">
                      <thead><tr className="text-left text-slate-500"><th className="px-2 py-1">Excel sütunu</th>{s.basliklar.map((b, j) => <th key={j} className="px-2 py-1 font-semibold text-slate-800">{b || `(${j + 1}. sütun)`}</th>)}</tr></thead>
                      <tbody>
                        <tr><td className="px-2 py-1 text-slate-500">Program alanı</td>{s.basliklar.map((_, j) => (
                          <td key={j} className="px-1 py-1">
                            <select name={`k_${s.indeks}_${j}`} defaultValue={s.ayar.kolonlar[j] ?? ""} aria-label={`${s.basliklar[j]} sütunu`} className={clsx("min-h-8 w-36 rounded px-1 text-xs ring-1", s.ayar.kolonlar[j] ? "bg-emerald-50 ring-emerald-300" : "ring-slate-300")}>
                              <option value="">— alma —</option>
                              {Object.entries(ALANLAR[tur]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                          </td>
                        ))}</tr>
                        <tr><td className="px-2 py-1 text-slate-500">Örnek</td>{s.ornekler.map((o, j) => <td key={j} className="max-w-36 truncate px-2 py-1 text-slate-600">{o}</td>)}</tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="rakam min-w-full text-xs [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1">
                      <thead className="bg-slate-50 text-left text-slate-500"><tr><th>Satır</th><th>Durum</th><th>Tarih</th><th>İrsaliye</th><th>Tedarikçi</th>
                        {tur === "beton" && <><th>Sınıf</th><th className="text-right">m³</th><th>Mahal</th><th className="text-right">B.Fiyat</th></>}
                        {tur === "demir" && <><th>Çaplar (kg)</th><th className="text-right">Ton fiyatı</th></>}
                        {tur === "duvar" && <><th>Malzeme</th><th className="text-right">Palet</th><th className="text-right">Adet</th><th className="text-right">B.Fiyat</th></>}
                        <th className="text-right">KDV</th></tr></thead>
                      <tbody>
                        {s.kayitlar.slice(0, 15).map((k) => (
                          <tr key={k.satirNo} className={clsx("border-t border-slate-100", k.hata && "bg-red-50/60", k.mukerrer && "bg-slate-50 text-slate-400")}>
                            <td>{k.satirNo}</td>
                            <td>{k.mukerrer ? "Mükerrer" : k.hata ? <span className="text-red-700">{k.hata}</span> : <CheckCircle2 className="size-3.5 text-emerald-600" />}</td>
                            <td>{k.deger.tarih}</td><td>{k.deger.irsaliyeNo}</td><td>{k.deger.tedarikci}</td>
                            {tur === "beton" && <><td>{k.deger.betonSinifi}</td><td className="text-right">{k.deger.miktarM3}</td><td>{k.deger.dokumMahalli}</td><td className="text-right">{k.deger.birimFiyat}</td></>}
                            {tur === "demir" && <><td>{(JSON.parse(k.deger.kalemler || "[]") as { cap: number; kg: string }[]).map((x) => `Ø${x.cap}: ${Number(x.kg).toLocaleString("tr-TR")}`).join(" · ")}</td><td className="text-right">{k.deger.tonFiyati}</td></>}
                            {tur === "duvar" && <><td>{k.deger.malzeme}</td><td className="text-right">{k.deger.palet}</td><td className="text-right">{k.deger.adet}</td><td className="text-right">{k.deger.birimFiyat}</td></>}
                            <td className="text-right">%{k.deger.kdvOrani}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {s.kayitlar.length > 15 && <p className="mt-1 text-xs text-slate-500">… ve {s.kayitlar.length - 15} satır daha</p>}
                  </div>
                </>
              )}
            </Kart>
          );
        })}
        {sayfalar.length > 0 && <button className={butonSinifi("ikincil")}><RefreshCw className="size-4" /> Önizlemeyi güncelle</button>}
      </form>

      {sayfalar.length > 0 && (
        <Kart className="mt-5" baslik="2. Aktar" aciklama={`${toplam.gecerli} kayıt aktarılacak · ${toplam.hatali} hatalı · ${toplam.mukerrer} mükerrer atlanacak. Tedarikçi ve malzeme adları sistemde yoksa otomatik oluşturulur.`}>
          <EylemFormu eylem={excelUygula} onay={`${toplam.gecerli} kayıt projeye aktarılsın mı?`}>
            <input type="hidden" name="projeId" value={projeId} />
            <input type="hidden" name="dosya" value={dosya.id} />
            {gizliAyarlar}
            <GonderButonu><Upload className="size-4" /> {toplam.gecerli} kaydı içe aktar</GonderButonu>
          </EylemFormu>
        </Kart>
      )}
    </>
  );
}
