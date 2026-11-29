import { Plus } from "lucide-react";
import type { Role, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { kullaniciGuncelle, kullaniciOlustur } from "@/modules/kullanici/actions";
import { kullaniciOzeti } from "@/modules/kullanici/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Kart, Onay, Rozet, SayfaBasligi, Secim, Uyari, butonSinifi } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Kullanıcılar" };

export default async function Kullanicilar() {
  const u = await sayfaYetkisi("kullanici:yonet");
  const [kullanicilar, roller, ozet] = await Promise.all([
    prisma.user.findMany({ include: { role: true }, orderBy: [{ aktif: "desc" }, { adSoyad: "asc" }] }),
    prisma.role.findMany({ orderBy: { ad: "asc" } }),
    kullaniciOzeti(),
  ]);
  const dolu = ozet.aktif >= ozet.limit;
  return (
    <>
      <SayfaBasligi baslik="Kullanıcılar" aciklama={`${ozet.aktif} / ${ozet.limit} aktif kullanıcı (lisans sınırı)`} />
      <Kart className="mb-5">
        {dolu ? (
          <Uyari tur="uyari">Lisanstaki kullanıcı sınırı ({ozet.limit}) dolu. Yeni kullanıcı için bir kullanıcıyı pasifleştirin veya lisansı yükseltin.</Uyari>
        ) : (
          <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Kullanıcı</span>}>
            <KullaniciFormu roller={roller} />
          </Acilir>
        )}
      </Kart>
      <Kart govdeSinifi="p-0 sm:p-0">
        <ul className="divide-y divide-slate-100">
          {kullanicilar.map((k) => (
            <li key={k.id} className="px-4 py-3">
              <details>
                <summary className="flex flex-wrap items-center gap-2">
                  <span className={k.aktif ? "font-medium" : "font-medium text-slate-400 line-through"}>{k.adSoyad}</span>
                  <span className="text-sm text-slate-500">{k.eposta}</span>
                  <Rozet renk={k.role.kod === "ADMIN" ? "turuncu" : "gri"}>{k.role.ad}</Rozet>
                  {!k.aktif && <Rozet renk="kirmizi">Pasif</Rozet>}
                  {k.id === u.id && <Rozet renk="mavi">Siz</Rozet>}
                  <span className="ml-auto text-xs text-slate-500">Son giriş: {zamanTR(k.sonGiris)}</span>
                </summary>
                <div className="mt-3"><KullaniciFormu kullanici={k} roller={roller} /></div>
              </details>
            </li>
          ))}
        </ul>
      </Kart>
    </>
  );
}

function KullaniciFormu({ kullanici, roller }: { kullanici?: User; roller: Role[] }) {
  return (
    <EylemFormu eylem={kullanici ? kullaniciGuncelle : kullaniciOlustur} sifirla={!kullanici} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {kullanici && <input type="hidden" name="id" value={kullanici.id} />}
      <Alan etiket="Ad soyad" zorunlu><Girdi name="adSoyad" defaultValue={kullanici?.adSoyad} required /></Alan>
      <Alan etiket="E-posta" zorunlu><Girdi name="eposta" type="email" defaultValue={kullanici?.eposta} required /></Alan>
      <Alan etiket="Telefon"><Girdi name="telefon" type="tel" defaultValue={kullanici?.telefon ?? ""} /></Alan>
      <Alan etiket="Rol" zorunlu>
        <Secim name="roleId" defaultValue={kullanici?.roleId ?? ""} required><option value="">—</option>{roller.map((r) => <option key={r.id} value={r.id}>{r.ad}</option>)}</Secim>
      </Alan>
      <Alan etiket={kullanici ? "Yeni şifre" : "Şifre"} zorunlu={!kullanici} ipucu={kullanici ? "Değiştirmek için doldurun; açık oturumlar kapanır" : "En az 8 karakter, harf ve rakam"}>
        <Girdi name="sifre" type="password" autoComplete="new-password" required={!kullanici} />
      </Alan>
      {kullanici && <Onay name="aktif" etiket="Aktif (lisans sınırına sayılır)" defaultChecked={kullanici.aktif} />}
      <div className="flex items-end"><GonderButonu>{kullanici ? "Kaydet" : "Ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}
