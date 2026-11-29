import Link from "next/link";
import { Calculator, ClipboardList, HardHat, Pencil, Truck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { ProjeFormu } from "@/modules/proje/ProjeFormu";
import { projeUyesiCikar, projeUyesiEkle } from "@/modules/proje/actions";
import { projeButceOzeti } from "@/modules/kesif/service";
import { ButceOzetiTablosu } from "@/modules/kesif/ButceOzeti";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Kart, Rozet, SayfaBasligi, Secim, Tablo, butonSinifi } from "@/components/ui";
import { PROJE_DURUM, tarihTR } from "@/lib/etiket";

export default async function ProjeDetay({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId);
  const yonet = projeYetkisiVar(u, projeId, "proje:yonet");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const kesifGor = projeYetkisiVar(u, projeId, "kesif:goruntule");

  const [uyeler, kullanicilar, roller, isverenler, ozet] = await Promise.all([
    prisma.projeUyesi.findMany({ where: { projeId }, include: { user: { include: { role: true } }, role: true }, orderBy: { user: { adSoyad: "asc" } } }),
    yonet ? prisma.user.findMany({ where: { aktif: true }, orderBy: { adSoyad: "asc" } }) : [],
    yonet ? prisma.role.findMany({ orderBy: { ad: "asc" } }) : [],
    yonet ? prisma.cari.findMany({ where: { tipler: { has: "ISVEREN" }, deletedAt: null }, select: { id: true, unvan: true } }) : [],
    fiyat && kesifGor ? projeButceOzeti(projeId) : null,
  ]);

  const kisayollar = [
    { href: `/projeler/${projeId}/kesif`, ad: "Keşif & Bütçe", ikon: Calculator, aktif: kesifGor },
    { href: "#", ad: "Puantaj", ikon: HardHat, aktif: false },
    { href: "#", ad: "Beton / Demir / Bims", ikon: Truck, aktif: false },
    { href: "#", ad: "Günlük Rapor", ikon: ClipboardList, aktif: false },
  ];

  return (
    <>
      <SayfaBasligi
        ust={<Link href="/projeler" className="hover:underline">Projeler</Link>}
        baslik={proje.ad}
        aciklama={<>{proje.kod} · {proje.isveren?.unvan ?? "İşveren yok"} · {tarihTR(proje.baslangic)} – {tarihTR(proje.planlananBitis)}</>}
        eylem={<Rozet renk={PROJE_DURUM[proje.durum].renk}>{PROJE_DURUM[proje.durum].ad}</Rozet>}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {kisayollar.map((k) =>
          k.aktif ? (
            <Link key={k.ad} href={k.href} className="flex items-center gap-3 rounded-xl bg-white p-4 text-sm font-medium shadow-sm ring-1 ring-slate-200 hover:ring-marka-500">
              <k.ikon className="size-5 text-marka-600" /> {k.ad}
            </Link>
          ) : (
            <div key={k.ad} className="flex items-center gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-400 ring-1 ring-slate-200" title="Faz 2'de eklenecek">
              <k.ikon className="size-5" /> {k.ad}
            </div>
          ),
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          {ozet && (
            <Kart baslik="Bütçe ve Gerçekleşen" aciklama="Onaylı (geçerli) keşif revizyonlarına göre · KDV hariç" govdeSinifi="p-0 sm:p-0">
              {ozet.kesifBazinda.length === 0 ? (
                <div className="p-4"><BosDurum baslik="Onaylı keşif yok" aciklama="Bütçe, onaylanan keşif revizyonundan oluşur." /></div>
              ) : (
                <ButceOzetiTablosu ozet={ozet} />
              )}
            </Kart>
          )}
          {yonet && (
            <Kart>
              <Acilir ozet={<span className={butonSinifi("ikincil", true)}><Pencil className="size-3.5" /> Proje bilgilerini düzenle</span>}>
                <ProjeFormu proje={proje} isverenler={isverenler} />
              </Acilir>
            </Kart>
          )}
        </div>

        <Kart baslik="Proje ekibi" aciklama="Yalnızca ekipteki kullanıcılar projeyi görür" govdeSinifi="p-0 sm:p-0">
          {uyeler.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Henüz üye yok. Admin tüm projeleri görür.</p>
          ) : (
            <Tablo>
              <tbody>
                {uyeler.map((m) => (
                  <tr key={m.userId}>
                    <td>
                      <div className="font-medium">{m.user.adSoyad}</div>
                      <div className="text-xs text-slate-500">{(m.role ?? m.user.role).ad}{m.role && " (projeye özel)"}</div>
                    </td>
                    {yonet && (
                      <td className="text-right">
                        <EylemFormu eylem={projeUyesiCikar} onay={`${m.user.adSoyad} projeden çıkarılsın mı?`} mesajGizle>
                          <input type="hidden" name="projeId" value={projeId} />
                          <input type="hidden" name="userId" value={m.userId} />
                          <GonderButonu tur="hayalet" kucuk>Çıkar</GonderButonu>
                        </EylemFormu>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
          {yonet && (
            <EylemFormu eylem={projeUyesiEkle} className="space-y-2 border-t border-slate-100 p-4">
              <input type="hidden" name="projeId" value={projeId} />
              <Alan etiket="Kullanıcı">
                <Secim name="userId" required>
                  <option value="">— Seçin —</option>
                  {kullanicilar.filter((k) => !uyeler.some((m) => m.userId === k.id)).map((k) => <option key={k.id} value={k.id}>{k.adSoyad}</option>)}
                </Secim>
              </Alan>
              <Alan etiket="Bu projedeki rolü" ipucu="Boş bırakılırsa kullanıcının genel rolü geçerlidir.">
                <Secim name="roleId">
                  <option value="">Genel rolü</option>
                  {roller.filter((r) => r.kod !== "ADMIN").map((r) => <option key={r.id} value={r.id}>{r.ad}</option>)}
                </Secim>
              </Alan>
              <GonderButonu kucuk>Ekibe ekle</GonderButonu>
            </EylemFormu>
          )}
        </Kart>
      </div>
    </>
  );
}
