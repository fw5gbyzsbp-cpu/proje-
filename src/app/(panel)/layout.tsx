import { YanMenu, type MenuGrubu, type MenuOgesi } from "@/components/menu";
import { oturumGerekli, yetkiVar } from "@/modules/yetki/guard";
import { lisansDurumu } from "@/modules/lisans/service";
import { cikisEylemi } from "@/modules/auth/actions";
import { prisma } from "@/lib/prisma";
import { bildirimler } from "@/modules/bildirim/service";
import { LogOut } from "lucide-react";
import { Bildirimler } from "@/components/bildirim";
import { CevrimdisiDurum } from "@/offline/CevrimdisiDurum";
import { SwKayit } from "@/offline/SwKayit";
import type { Yetki } from "@/modules/yetki/katalog";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await oturumGerekli();
  const [lisans, ayar, bildirimListesi] = await Promise.all([lisansDurumu(), prisma.sirketAyarlari.findUnique({ where: { id: 1 } }), bildirimler(u)]);
  const yeniRapor = bildirimListesi.filter((b) => b.kategori === "Rapor").length;
  const onaylar = bildirimListesi.filter((b) => b.kategori === "Onay");
  const onemli = bildirimListesi.filter((b) => b.seviye !== "bilgi").length;
  const y = (yetki: Yetki) => yetkiVar(u, yetki);

  const oge = (kosul: boolean, o: MenuOgesi): MenuOgesi[] => (kosul ? [o] : []);
  const gruplar: MenuGrubu[] = [
    {
      baslik: "Genel",
      ogeler: [
        { href: "/", etiket: "Ana Sayfa", ikon: "panel" } as MenuOgesi,
        ...oge(y("proje:goruntule"), { href: "/projeler", etiket: "Projeler", ikon: "proje" }),
        ...oge(true, { href: "/onaylarim", etiket: "Onay Bekleyenler", ikon: "onay", rozet: onaylar.length || undefined }),
        ...oge(true, { href: "/bildirimler", etiket: "Bildirimler", ikon: "bildirim", rozet: onemli || undefined }),
        ...oge(true, { href: "/raporlar", etiket: "Raporlar", ikon: "rapor", rozet: yeniRapor || undefined }),
        ...oge(y("satinalma:talep") || y("satinalma:yonet"), { href: "/satinalma", etiket: "Satın Alma", ikon: "satinalma" }),
        ...oge(y("sozlesme:goruntule"), { href: "/sozlesmeler", etiket: "Sözleşme & Hakediş", ikon: "sozlesme" }),
        ...oge(y("finans:goruntule"), { href: "/finans", etiket: "Finans", ikon: "finans" }),
        ...oge(y("depo:yonet"), { href: "/depo", etiket: "Depo & Stok", ikon: "depo" }),
        ...oge(y("satis:goruntule"), { href: "/satis", etiket: "Satış", ikon: "satis" }),
      ],
    },
    {
      baslik: "Tanımlar",
      ogeler: [
        ...oge(y("poz:goruntule"), { href: "/poz-kutuphanesi", etiket: "Poz Kütüphanesi", ikon: "poz" }),
        ...oge(y("cari:goruntule"), { href: "/cariler", etiket: "Cariler", ikon: "cari" }),
        ...oge(y("personel:yonet"), { href: "/personel", etiket: "Personel", ikon: "saha" }),
        ...oge(y("ik:yonet"), { href: "/ik", etiket: "İnsan Kaynakları", ikon: "ik" }),
        ...oge(y("bordro:yonet"), { href: "/ik/bordro", etiket: "Bordro", ikon: "bordro" }),
        ...oge(y("saha:giris"), { href: "/ekipmanlar", etiket: "Ekipmanlar", ikon: "rapor" }),
      ],
    },
    {
      baslik: "Yönetim",
      ogeler: [
        ...oge(y("kullanici:yonet"), { href: "/yonetim/kullanicilar", etiket: "Kullanıcılar", ikon: "kullanici" }),
        ...oge(y("rol:yonet"), { href: "/yonetim/roller", etiket: "Roller ve Yetkiler", ikon: "rol" }),
        ...oge(y("onay-kurali:yonet"), { href: "/yonetim/onay-kurallari", etiket: "Onay Kuralları", ikon: "onay" }),
        ...oge(y("oturum:yonet"), { href: "/yonetim/oturumlar", etiket: "Aktif Oturumlar", ikon: "oturum" }),
        ...oge(y("lisans:yonet"), { href: "/yonetim/lisans", etiket: "Lisans", ikon: "lisans" }),
        ...oge(y("ayar:yonet"), { href: "/yonetim/ayarlar", etiket: "Şirket Ayarları", ikon: "ayar" }),
        ...oge(y("ayar:yonet"), { href: "/yonetim/api", etiket: "API Anahtarları", ikon: "lisans" }),
        ...oge(y("ayar:yonet"), { href: "/yonetim/guncelleme", etiket: "Güncelleme", ikon: "guncelleme" }),
        ...oge(y("audit:goruntule"), { href: "/yonetim/denetim", etiket: "Değişiklik Geçmişi", ikon: "denetim" }),
      ],
    },
  ].filter((g) => g.ogeler.length > 0);

  return (
    <div className="min-h-dvh">
      <YanMenu
        gruplar={gruplar}
        ust={ayar?.unvan ?? lisans.yuk?.musteriUnvani ?? "Kurulum"}
        alt={
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">{u.adSoyad}</div>
              <div className="truncate text-xs text-slate-400">{u.role.ad}</div>
            </div>
            <form action={cikisEylemi}>
              <button className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" title="Çıkış yap" aria-label="Çıkış yap"><LogOut className="size-4" /></button>
            </form>
          </div>
        }
      />
      <div className="min-w-0 lg:pl-64 print:pl-0">
        <SwKayit />
        <CevrimdisiDurum />
        {!lisans.yazilabilir && (
          <div className="bg-red-600 px-4 py-2 text-center text-sm font-medium text-white print:hidden">
            {lisans.mesaj} {lisans.kod !== "SURESI_DOLMUS" && "Kayıt girişi kapalı."}{" "}
            {y("lisans:yonet") && <a href="/yonetim/lisans" className="underline">Lisans yükle →</a>}
          </div>
        )}
        {lisans.yazilabilir && lisans.kalanGun !== undefined && lisans.kalanGun <= 30 && (
          <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 print:hidden">Lisansın bitmesine {lisans.kalanGun} gün kaldı.</div>
        )}
        <main className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 lg:py-8 print:max-w-none print:p-0">{children}</main>
        <Bildirimler />
      </div>
    </div>
  );
}
