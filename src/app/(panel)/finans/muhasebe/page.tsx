import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { muhasebeFisi, parametreler } from "@/modules/muhasebe/service";
import { muhasebeIsaretKaldir, muhasebeIsaretle } from "@/modules/muhasebe/actions";
import { VARSAYILAN_KODLAR, type HesapKodlari } from "@/modules/muhasebe/fis";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, SayfaBasligi, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { FinansSekmeleri } from "../ortak";

export const metadata = { title: "Muhasebe aktarımı" };

const KOD_AD: [keyof Omit<HesapKodlari, "cariAltHesap">, string][] = [
  ["gider", "Alış (maliyet)"], ["gelir", "Satış geliri"], ["indirilecekKdv", "İndirilecek KDV"], ["hesaplananKdv", "Hesaplanan KDV"], ["tevkifat", "KDV tevkifatı"],
  ["saticilar", "Satıcılar"], ["alicilar", "Alıcılar"], ["banka", "Banka (kodsuz)"], ["kasa", "Kasa (kodsuz)"], ["finansmanGideri", "Banka masrafı"], ["faizGeliri", "Faiz geliri"],
];
const GOSTER = 300;

export default async function Muhasebe({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const yonet = yetkiVar(u, "muhasebe:aktar");
  const sp = await searchParams;
  const { aralik, kodlar } = parametreler(sp);
  const { satirlar, faturaSayisi, hareketSayisi } = await muhasebeFisi(aralik, kodlar);
  const gs = (t: Date) => t.toISOString().slice(0, 10);
  const indir = `/api/muhasebe/fis?${new URLSearchParams(Object.entries(sp).filter((x): x is [string, string] => !!x[1])).toString()}`;
  const borc = satirlar.reduce((s, r) => s.add(r.borc), d(0));
  const fisSayisi = new Set(satirlar.map((r) => r.fisNo)).size;
  const kodDegisti = KOD_AD.some(([k]) => kodlar[k] !== VARSAYILAN_KODLAR[k]) || !kodlar.cariAltHesap;

  return (
    <>
      <SayfaBasligi baslik="Finans" aciklama="Faturaları ve ödeme/tahsilatları muhasebe programına yevmiye fişi olarak aktarın." />
      <FinansSekmeleri aktif="/finans/muhasebe" />

      <Kart className="mb-5">
        <form className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <Alan etiket="Başlangıç"><Girdi type="date" name="bas" defaultValue={gs(aralik.bas)} /></Alan>
            <Alan etiket="Bitiş"><Girdi type="date" name="bit" defaultValue={gs(aralik.bit)} /></Alan>
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="tumu" value="1" defaultChecked={!aralik.sadeceYeni} /> Daha önce aktarılanları da göster</label>
            <button className={butonSinifi("ikincil")}>Göster</button>
          </div>
          <Acilir acik={kodDegisti} ozet={<span className="cursor-pointer text-sm text-marka-700 underline">Hesap kodları{kodDegisti ? " (değiştirildi)" : ""}</span>}>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 [&>*]:min-w-0">
              {KOD_AD.map(([k, ad]) => <Alan key={k} etiket={ad}><Girdi name={`k_${k}`} defaultValue={kodlar[k]} inputMode="decimal" /></Alan>)}
              <label className="col-span-2 flex items-center gap-2 text-sm"><input type="hidden" name="alt" value="0" /><input type="checkbox" name="alt" value="1" defaultChecked={kodlar.cariAltHesap} /> Cari alt hesabı ekle (320.<i>cari kodu</i>)</label>
            </div>
            <p className="mt-2 text-xs text-slate-500">Banka ve kasaların kendi muhasebe kodu Banka &amp; kasa sekmesinde girilir; girilmemişse yukarıdaki kod kullanılır. Kodları değiştirdikten sonra Göster&apos;e basın.</p>
          </Acilir>
        </form>
      </Kart>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <Istatistik etiket="Fatura" deger={<span data-fatura-sayisi={faturaSayisi}>{faturaSayisi}</span>} />
        <Istatistik etiket="Ödeme / tahsilat / virman" deger={hareketSayisi} />
        <Istatistik etiket="Fiş" deger={<span data-fis-sayisi={fisSayisi}>{fisSayisi}</span>} alt={`${satirlar.length} satır`} />
        <Istatistik etiket="Borç = Alacak" deger={formatPara(borc)} />
      </div>

      {satirlar.length === 0 ? <Kart><BosDurum baslik="Bu aralıkta aktarılacak kayıt yok" aciklama={aralik.sadeceYeni ? "Daha önce aktarılanları görmek için kutuyu işaretleyin." : undefined} /></Kart> : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <a href={indir} className={butonSinifi("birincil")} data-indir>Excel indir (yevmiye fişi)</a>
            {yonet && aralik.sadeceYeni && (
              <EylemFormu eylem={muhasebeIsaretle} onay="Bu aralıktaki kayıtlar 'aktarıldı' işaretlenecek ve artık silinemeyecek. Excel'i muhasebe programına aldıktan sonra yapın. Devam?">
                <input type="hidden" name="bas" value={gs(aralik.bas)} /><input type="hidden" name="bit" value={gs(aralik.bit)} />
                <GonderButonu tur="ikincil">Aktarıldı olarak işaretle</GonderButonu>
              </EylemFormu>
            )}
          </div>
          <Kart baslik="Fiş önizleme" aciklama={satirlar.length > GOSTER ? `İlk ${GOSTER} satır; tamamı Excel'de.` : "Logo, Mikro ve Netsis'te “Excel'den fiş aktar” ekranında sütunları eşleyin."} govdeSinifi="p-0 sm:p-0">
            <Tablo>
              <thead><tr><th>Fiş</th><th>Tarih</th><th>Hesap</th><th>Açıklama</th><th className="text-right">Borç</th><th className="text-right">Alacak</th><th>Belge</th></tr></thead>
              <tbody className="rakam">
                {satirlar.slice(0, GOSTER).map((r, i) => (
                  <tr key={i} data-fis-satiri className={i > 0 && satirlar[i - 1].fisNo !== r.fisNo ? "border-t-2! border-slate-200!" : undefined}>
                    <td>{r.fisNo}</td><td className="whitespace-nowrap">{tarihTR(r.tarih)}</td><td className="whitespace-nowrap font-mono text-xs">{r.hesapKodu}</td>
                    <td className="text-xs">{r.aciklama}</td><td className="text-right">{d(r.borc).isZero() ? "" : formatPara(r.borc)}</td><td className="text-right">{d(r.alacak).isZero() ? "" : formatPara(r.alacak)}</td><td className="text-xs">{r.belgeNo}</td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          </Kart>
        </>
      )}

      {yonet && yetkiVar(u, "ayar:yonet") && !aralik.sadeceYeni && (
        <div className="mt-5"><Uyari>
          <EylemFormu eylem={muhasebeIsaretKaldir} onay="Bu aralıktaki kayıtların 'aktarıldı' işareti kaldırılacak. Muhasebe programında silinmediyse çift kayıt olur. Devam?" className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="bas" value={gs(aralik.bas)} /><input type="hidden" name="bit" value={gs(aralik.bit)} />
            <span className="text-sm">Yanlışlıkla işaretlendiyse bu aralığın işaretini kaldırabilirsiniz.</span>
            <GonderButonu kucuk tur="tehlike">İşareti kaldır</GonderButonu>
          </EylemFormu>
        </Uyari></div>
      )}
    </>
  );
}
