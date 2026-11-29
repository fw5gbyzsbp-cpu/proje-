import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { lisansDurumu } from "@/modules/lisans/service";
import { lisansDosyasiYukle } from "@/modules/ayarlar/actions";
import { kullaniciOzeti } from "@/modules/kullanici/service";
import { aktifOturumKosulu } from "@/modules/auth/oturum";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, Girdi, Istatistik, Kart, MetinAlani, SayfaBasligi, Uyari } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";

export const metadata = { title: "Lisans" };

export default async function Lisans() {
  await sayfaYetkisi("lisans:yonet");
  const [l, k, oturum] = await Promise.all([lisansDurumu(), kullaniciOzeti(), prisma.session.count({ where: aktifOturumKosulu() })]);
  return (
    <>
      <SayfaBasligi baslik="Lisans" aciklama={l.yuk ? `${l.yuk.musteriUnvani} · lisans no ${l.yuk.lisansAnahtari.slice(0, 8)}…` : undefined} />
      <div className="mb-5"><Uyari tur={l.yazilabilir ? "basari" : "hata"}>{l.mesaj}</Uyari></div>
      {l.yuk && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Istatistik etiket="Kullanıcı" deger={`${k.aktif} / ${l.yuk.maxKullanici}`} alt="aktif / izin verilen" />
          <Istatistik etiket="Eş zamanlı oturum" deger={`${oturum} / ${l.yuk.maxEszamanliOturum}`} alt="şu an / izin verilen" />
          <Istatistik etiket="Başlangıç" deger={tarihTR(new Date(l.yuk.baslangic))} />
          <Istatistik etiket="Bitiş" deger={tarihTR(new Date(l.yuk.bitis))} alt={l.kalanGun !== undefined ? `${Math.max(0, l.kalanGun)} gün kaldı` : undefined} renk={l.yazilabilir ? undefined : "kirmizi"} />
        </div>
      )}
      <Kart baslik="Lisans yükle / yenile" aciklama="Size iletilen .lic dosyasını seçin veya içeriğini yapıştırın.">
        <EylemFormu eylem={lisansDosyasiYukle} className="space-y-3" sifirla>
          <Alan etiket="Lisans dosyası"><Girdi type="file" name="dosya" accept=".lic,.txt" className="file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1" /></Alan>
          <Alan etiket="veya lisans içeriği"><MetinAlani name="icerik" placeholder="INSERP1.…" className="font-mono text-xs" /></Alan>
          <GonderButonu>Lisansı yükle</GonderButonu>
        </EylemFormu>
      </Kart>
    </>
  );
}
