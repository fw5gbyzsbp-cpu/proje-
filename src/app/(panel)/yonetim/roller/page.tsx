import { Plus } from "lucide-react";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { rolKaydet } from "@/modules/kullanici/actions";
import { YETKILER } from "@/modules/yetki/katalog";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Kart, Onay, Rozet, SayfaBasligi, butonSinifi } from "@/components/ui";

export const metadata = { title: "Roller ve Yetkiler" };

const GRUP_AD: Record<string, string> = {
  kullanici: "Yönetim", rol: "Yönetim", lisans: "Yönetim", oturum: "Yönetim", ayar: "Yönetim", audit: "Yönetim",
  proje: "Ana veriler", cari: "Ana veriler", poz: "Ana veriler", kesif: "Keşif ve bütçe", fiyat: "Fiyat görünürlüğü",
  personel: "Saha", saha: "Saha", "gunluk-rapor": "Saha", satinalma: "Satın alma ve depo", depo: "Satın alma ve depo",
  hakedis: "Hakediş ve muhasebe", muhasebe: "Hakediş ve muhasebe",
};

export default async function Roller() {
  await sayfaYetkisi("rol:yonet");
  const roller = await prisma.role.findMany({ include: { _count: { select: { kullanicilar: true } } }, orderBy: [{ sistemRolu: "desc" }, { ad: "asc" }] });
  return (
    <>
      <SayfaBasligi baslik="Roller ve Yetkiler" aciklama="Rollerin yetkilerini düzenleyin veya yeni rol tanımlayın." />
      <Kart className="mb-5">
        <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Rol</span>}><RolFormu /></Acilir>
      </Kart>
      <div className="space-y-3">
        {roller.map((r) => (
          <Kart key={r.id}>
            <details>
              <summary className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{r.ad}</span>
                {r.sistemRolu && <Rozet>Sistem rolü</Rozet>}
                <span className="ml-auto text-xs text-slate-500">{r._count.kullanicilar} kullanıcı · {r.yetkiler.length} yetki</span>
              </summary>
              <div className="mt-4">{r.kod === "ADMIN" ? <p className="text-sm text-slate-600">Admin tüm yetkilere sahiptir ve değiştirilemez.</p> : <RolFormu rol={r} />}</div>
            </details>
          </Kart>
        ))}
      </div>
    </>
  );
}

function RolFormu({ rol }: { rol?: Role }) {
  const gruplar = new Map<string, [string, string][]>();
  for (const [k, v] of Object.entries(YETKILER)) {
    const g = GRUP_AD[k.split(":")[0]] ?? "Diğer";
    (gruplar.get(g) ?? gruplar.set(g, []).get(g)!).push([k, v]);
  }
  return (
    <EylemFormu eylem={rolKaydet} sifirla={!rol} className="space-y-4">
      {rol && <input type="hidden" name="id" value={rol.id} />}
      <Alan etiket="Rol adı" zorunlu className="max-w-sm"><Girdi name="ad" defaultValue={rol?.ad} required /></Alan>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[...gruplar].map(([g, ys]) => (
          <fieldset key={g} className="rounded-lg bg-slate-50 p-3">
            <legend className="px-1 text-xs font-semibold text-slate-600">{g}</legend>
            <div className="flex flex-col">
              {ys.map(([k, v]) => <Onay key={k} name="yetki" value={k} etiket={v} defaultChecked={rol?.yetkiler.includes(k)} />)}
            </div>
          </fieldset>
        ))}
      </div>
      <GonderButonu>Kaydet</GonderButonu>
    </EylemFormu>
  );
}
