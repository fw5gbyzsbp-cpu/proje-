import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { ayarKaydet } from "@/modules/ayarlar/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, Girdi, Kart, SayfaBasligi, SayiGirdi } from "@/components/ui";

export const metadata = { title: "Şirket Ayarları" };

export default async function Ayarlar() {
  await sayfaYetkisi("ayar:yonet");
  const a = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return (
    <>
      <SayfaBasligi baslik="Şirket Ayarları" aciklama="Rapor antetleri ve sistem varsayılanları" />
      <EylemFormu eylem={ayarKaydet} className="space-y-5">
        <Kart baslik="Antet bilgileri" aciklama="Word ve Excel raporlarının başlığında kullanılır">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Alan etiket="Ünvan" zorunlu className="sm:col-span-2 lg:col-span-3"><Girdi name="unvan" defaultValue={s(a?.unvan)} required /></Alan>
            <Alan etiket="Vergi dairesi"><Girdi name="vergiDairesi" defaultValue={s(a?.vergiDairesi)} /></Alan>
            <Alan etiket="Vergi no"><Girdi name="vergiNo" defaultValue={s(a?.vergiNo)} /></Alan>
            <Alan etiket="Telefon"><Girdi name="telefon" defaultValue={s(a?.telefon)} /></Alan>
            <Alan etiket="E-posta"><Girdi name="eposta" type="email" defaultValue={s(a?.eposta)} /></Alan>
            <Alan etiket="Adres" className="sm:col-span-2"><Girdi name="adres" defaultValue={s(a?.adres)} /></Alan>
          </div>
        </Kart>
        <Kart baslik="Varsayılanlar">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Alan etiket="Varsayılan KDV (%)" ipucu="Formlarda önerilen oran; kullanıcı her girişte değiştirebilir"><SayiGirdi name="varsayilanKdv" defaultValue={s(a?.varsayilanKdv ?? 20)} /></Alan>
            <Alan etiket="Fazla mesai katsayısı" ipucu="Saatlik ücret × katsayı"><SayiGirdi name="fazlaMesaiKatsayisi" defaultValue={s(a?.fazlaMesaiKatsayisi ?? 1.5)} /></Alan>
            <Alan etiket="Günlük çalışma saati" ipucu="Yevmiyeden saatlik ücret hesabı"><SayiGirdi name="gunlukCalismaSaati" defaultValue={s(a?.gunlukCalismaSaati ?? 9)} /></Alan>
            <Alan etiket="Saha kaydı kilit süresi (gün)" ipucu="Bu süreden eski kayıtları yalnızca yetkili düzenler"><SayiGirdi name="sahaKilitGun" defaultValue={s(a?.sahaKilitGun ?? 3)} /></Alan>
          </div>
        </Kart>
        <GonderButonu>Kaydet</GonderButonu>
      </EylemFormu>
    </>
  );
}
