import Link from "next/link";
import { Calculator, FileBarChart, FileUp, ClipboardList, FileSignature, FolderOpen, GanttChart, HardHat, ListChecks, Pencil, Receipt, Scale, ShoppingCart, Truck, Users, Warehouse } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { ProjeFormu } from "@/modules/proje/ProjeFormu";
import { projeUyesiCikar, projeUyesiEkle } from "@/modules/proje/actions";
import { projeButceOzeti } from "@/modules/kesif/service";
import { ButceOzetiTablosu } from "@/modules/kesif/ButceOzeti";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Kart, Rozet, SayfaBasligi, Secim, Tablo, butonSinifi } from "@/components/ui";
import { ASAMA_DURUM, PROJE_DURUM, TEKLIF_DURUM, tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";

export default async function ProjeDetay({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId);
  const yonet = projeYetkisiVar(u, projeId, "proje:yonet");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const kesifGor = projeYetkisiVar(u, projeId, "kesif:goruntule");

  const teklifGor = projeYetkisiVar(u, projeId, "teklif:goruntule");
  const depoId = (await prisma.depo.findFirst({ where: { projeId }, orderBy: { kod: "asc" }, select: { id: true } }))?.id;
  const [sonTeklif, asamalar, dosyaSayisi] = await Promise.all([
    teklifGor ? prisma.projeTeklifi.findFirst({ where: { projeId }, orderBy: { teklifNo: "desc" } }) : null,
    prisma.projeAsamasi.findMany({ where: { projeId }, orderBy: [{ grup: "asc" }, { siraNo: "asc" }] }),
    prisma.dosya.count({ where: { projeId, deletedAt: null, sonSurum: true } }),
  ]);
  const sayilanAsama = asamalar.filter((a) => a.durum !== "GEREKMIYOR");
  const bitenAsama = sayilanAsama.filter((a) => a.durum === "TAMAMLANDI").length;
  const siradakiAsama = sayilanAsama.find((a) => a.durum !== "TAMAMLANDI");
  const [uyeler, kullanicilar, roller, isverenler, ozet] = await Promise.all([
    prisma.projeUyesi.findMany({ where: { projeId }, include: { user: { include: { role: true } }, role: true }, orderBy: { user: { adSoyad: "asc" } } }),
    yonet ? prisma.user.findMany({ where: { aktif: true }, orderBy: { adSoyad: "asc" } }) : [],
    yonet ? prisma.role.findMany({ orderBy: { ad: "asc" } }) : [],
    yonet ? prisma.cari.findMany({ where: { tipler: { has: "ISVEREN" }, deletedAt: null }, select: { id: true, unvan: true } }) : [],
    fiyat && kesifGor ? projeButceOzeti(projeId) : null,
  ]);

  const kisayollar = [
    { href: `/projeler/${projeId}/kesif`, ad: "Keşif & Bütçe", ikon: Calculator, aktif: kesifGor },
    { href: `/projeler/${projeId}/dolayli`, ad: "Dolaylı Maliyetler", ikon: Receipt, aktif: teklifGor },
    { href: `/projeler/${projeId}/teklifler`, ad: "Teklifler", ikon: FileSignature, aktif: teklifGor },
    { href: `/projeler/${projeId}/is-programi`, ad: "İş Programı", ikon: GanttChart, aktif: true },
    { href: `/projeler/${projeId}/asamalar`, ad: "Proje Aşamaları", ikon: ListChecks, aktif: true },
    { href: `/projeler/${projeId}/raporlar`, ad: "Raporlar", ikon: FileBarChart, aktif: true },
    { href: `/projeler/${projeId}/ice-aktar`, ad: "Excel'den Aktar", ikon: FileUp, aktif: projeYetkisiVar(u, projeId, "saha:kilitli-duzenle") },
    { href: `/projeler/${projeId}/sozlesmeler`, ad: "Sözleşme & Hakediş", ikon: FileSignature, aktif: projeYetkisiVar(u, projeId, "sozlesme:goruntule") },
    { href: `/satinalma?projeId=${projeId}`, ad: "Satın Alma", ikon: ShoppingCart, aktif: projeYetkisiVar(u, projeId, "satinalma:talep") || projeYetkisiVar(u, projeId, "satinalma:yonet") },
    { href: `/projeler/${projeId}/dokumanlar`, ad: `Dokümanlar (${dosyaSayisi})`, ikon: FolderOpen, aktif: projeYetkisiVar(u, projeId, "dokuman:goruntule") },
    { href: `/projeler/${projeId}/puantaj`, ad: "Günlük Puantaj", ikon: HardHat, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/ekipman`, ad: "Ekipman Puantajı", ikon: Truck, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/taseron`, ad: "Taşeron Puantajı", ikon: Users, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/beton`, ad: "Beton Girişi", ikon: Truck, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/demir`, ad: "Demir Girişi", ikon: Truck, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/duvar`, ad: "Bims / Tuğla", ikon: Truck, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/depo?depo=${depoId ?? ""}`, ad: "Şantiye Deposu", ikon: Warehouse, aktif: !!depoId && projeYetkisiVar(u, projeId, "depo:yonet") },
    { href: `/projeler/${projeId}/malzeme-karsilastirma`, ad: "Beton & Demir Karşılaştırma", ikon: Scale, aktif: kesifGor || projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/imalat`, ad: "İmalat / İlerleme", ikon: ListChecks, aktif: projeYetkisiVar(u, projeId, "saha:giris") },
    { href: `/projeler/${projeId}/gunluk-rapor`, ad: "Günlük Rapor", ikon: ClipboardList, aktif: true },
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
        {kisayollar.filter((k) => k.aktif || k.href === "#").map((k) =>
          k.aktif ? (
            <Link key={k.ad} href={k.href} className="flex items-center gap-3 rounded-xl bg-white p-4 text-sm font-medium shadow-sm ring-1 ring-slate-200 hover:ring-marka-500">
              <k.ikon className="size-5 text-marka-600" /> {k.ad}
            </Link>
          ) : (
            <div key={k.ad} className="flex items-center gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-400 ring-1 ring-slate-200" title="Sonraki fazda eklenecek">
              <k.ikon className="size-5" /> {k.ad}
            </div>
          ),
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          {(sonTeklif || asamalar.length > 0) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {sonTeklif && (
                <Link href={`/projeler/${projeId}/teklifler/${sonTeklif.id}`} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 hover:ring-marka-500">
                  <div className="flex items-center justify-between text-xs text-slate-500">Son teklif <Rozet renk={TEKLIF_DURUM[sonTeklif.durum].renk}>{TEKLIF_DURUM[sonTeklif.durum].ad}</Rozet></div>
                  <div className="rakam mt-1 text-lg font-semibold">Teklif-{sonTeklif.teklifNo}{fiyat && ` · ${formatPara(sonTeklif.teklifBedeli)}`}</div>
                  <div className="text-xs text-slate-500">{tarihTR(sonTeklif.tarih)}</div>
                </Link>
              )}
              {asamalar.length > 0 && (
                <Link href={`/projeler/${projeId}/asamalar`} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 hover:ring-marka-500">
                  <div className="flex items-center justify-between text-xs text-slate-500">Proje aşamaları <span className="rakam">{bitenAsama} / {sayilanAsama.length}</span></div>
                  <div className="mt-2 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-emerald-500" style={{ width: `${sayilanAsama.length ? (bitenAsama / sayilanAsama.length) * 100 : 0}%` }} /></div>
                  <div className="mt-2 truncate text-sm">{siradakiAsama ? <>Sıradaki: <b>{siradakiAsama.ad}</b> <span className="text-xs text-slate-500">({ASAMA_DURUM[siradakiAsama.durum].ad})</span></> : "Tüm aşamalar tamamlandı"}</div>
                </Link>
              )}
            </div>
          )}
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
