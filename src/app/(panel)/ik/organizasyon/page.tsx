import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { orgBirimiKaydet, orgBirimiSil } from "@/modules/ik/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Alan, BosDurum, Girdi, Kart, Rozet, SayfaBasligi, Secim } from "@/components/ui";
import { IkSekmeleri } from "../ortak";

export const metadata = { title: "Organizasyon" };

type Birim = { id: string; ad: string; parentId: string | null; projeId: string | null; yoneticiUserId: string | null; proje: { ad: string } | null; yonetici: { adSoyad: string } | null; _count: { personeller: number } };

export default async function Organizasyon() {
  await sayfaYetkisi("ik:yonet");
  const [birimler, projeler, kullanicilar] = await Promise.all([
    prisma.orgBirimi.findMany({ include: { proje: { select: { ad: true } }, yonetici: { select: { adSoyad: true } }, _count: { select: { personeller: { where: { deletedAt: null, aktif: true } } } } }, orderBy: [{ siraNo: "asc" }, { ad: "asc" }] }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
    prisma.user.findMany({ where: { aktif: true }, select: { id: true, adSoyad: true }, orderBy: { adSoyad: "asc" } }),
  ]);
  const cocuklar = (pid: string | null): Birim[] => birimler.filter((b) => b.parentId === pid);
  const Agac = ({ pid, derinlik }: { pid: string | null; derinlik: number }) => (
    <>
      {cocuklar(pid).map((b) => (
        <li key={b.id} data-birim={b.ad}>
          <details className="py-2" style={{ paddingLeft: derinlik * 20 }}>
            <summary className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{b.ad}</span>
              {b.proje && <Rozet renk="mavi">{b.proje.ad}</Rozet>}
              {b.yonetici && <span className="text-xs text-slate-500">Yönetici: {b.yonetici.adSoyad}</span>}
              <span className="ml-auto text-xs text-slate-500">{b._count.personeller} personel</span>
              <SilButonu eylem={orgBirimiSil} id={b.id} onay={`${b.ad} silinsin mi?`} />
            </summary>
            <div className="mt-2"><BirimFormu birim={b} birimler={birimler} projeler={projeler} kullanicilar={kullanicilar} /></div>
          </details>
          <ul><Agac pid={b.id} derinlik={derinlik + 1} /></ul>
        </li>
      ))}
    </>
  );
  return (
    <>
      <SayfaBasligi baslik="Organizasyon" aciklama="Departman ve şantiye ekipleri. Personeli özlük sayfasından birime bağlayın." />
      <IkSekmeleri aktif="/ik/organizasyon" />
      <Kart baslik="Yeni birim" className="mb-5"><BirimFormu birimler={birimler} projeler={projeler} kullanicilar={kullanicilar} /></Kart>
      <Kart baslik="Organizasyon şeması">
        {birimler.length === 0 ? <BosDurum baslik="Birim yok" aciklama="Örn. Genel Müdürlük → Teknik Ofis, Satınalma, Muhasebe; Şantiye A → Kaba İnşaat Ekibi" /> : <ul className="divide-y divide-slate-100"><Agac pid={null} derinlik={0} /></ul>}
      </Kart>
    </>
  );
}

function BirimFormu({ birim, birimler, projeler, kullanicilar }: { birim?: Birim; birimler: Birim[]; projeler: { id: string; ad: string }[]; kullanicilar: { id: string; adSoyad: string }[] }) {
  return (
    <EylemFormu eylem={orgBirimiKaydet} sifirla={!birim} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {birim && <input type="hidden" name="id" value={birim.id} />}
      <Alan etiket="Birim adı" zorunlu><Girdi name="ad" defaultValue={birim?.ad} required /></Alan>
      <Alan etiket="Üst birim"><Secim name="parentId" defaultValue={birim?.parentId ?? ""}><option value="">— (en üst)</option>{birimler.filter((b) => b.id !== birim?.id).map((b) => <option key={b.id} value={b.id}>{b.ad}</option>)}</Secim></Alan>
      <Alan etiket="Şantiye (proje)"><Secim name="projeId" defaultValue={birim?.projeId ?? ""}><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
      <Alan etiket="Yönetici (kullanıcı)"><Secim name="yoneticiUserId" defaultValue={birim?.yoneticiUserId ?? ""}><option value="">—</option>{kullanicilar.map((k) => <option key={k.id} value={k.id}>{k.adSoyad}</option>)}</Secim></Alan>
      <div className="flex items-end"><GonderButonu>{birim ? "Kaydet" : "Ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}
