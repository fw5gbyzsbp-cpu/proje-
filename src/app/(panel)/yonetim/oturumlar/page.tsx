import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { aktifOturumKosulu, BOSTA_DAKIKA } from "@/modules/auth/oturum";
import { lisansDurumu } from "@/modules/lisans/service";
import { oturumuKapat } from "@/modules/kullanici/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { BosDurum, Kart, Rozet, SayfaBasligi, Tablo } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Aktif Oturumlar" };

function cihazAdi(ua: string | null) {
  if (!ua) return "Bilinmiyor";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "Diğer";
  const tarayici = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Tarayıcı";
  return `${tarayici} · ${os}`;
}

export default async function Oturumlar() {
  const u = await sayfaYetkisi("oturum:yonet");
  const [oturumlar, lisans] = await Promise.all([
    prisma.session.findMany({ where: aktifOturumKosulu(), include: { user: true }, orderBy: { sonAktivite: "desc" } }),
    lisansDurumu(),
  ]);
  const limit = lisans.yuk?.maxEszamanliOturum ?? 1;
  return (
    <>
      <SayfaBasligi baslik="Aktif Oturumlar" aciklama={`${oturumlar.length} / ${limit} eş zamanlı oturum · ${BOSTA_DAKIKA} dakika hareketsiz kalan oturum sınırdan düşer`} />
      <Kart govdeSinifi="p-0 sm:p-0">
        {oturumlar.length === 0 ? <div className="p-4"><BosDurum baslik="Aktif oturum yok" /></div> : (
          <Tablo>
            <thead><tr><th>Kullanıcı</th><th>Cihaz</th><th className="hidden sm:table-cell">IP</th><th>Son hareket</th><th className="hidden md:table-cell">Giriş</th><th /></tr></thead>
            <tbody>
              {oturumlar.map((o) => (
                <tr key={o.id}>
                  <td className="font-medium">{o.user.adSoyad} {o.id === u.oturumId && <Rozet renk="mavi">Bu oturum</Rozet>}</td>
                  <td>{cihazAdi(o.userAgent)}</td>
                  <td className="hidden font-mono text-xs sm:table-cell">{o.ipAdresi ?? "—"}</td>
                  <td>{zamanTR(o.sonAktivite)}</td>
                  <td className="hidden md:table-cell">{zamanTR(o.olusturma)}</td>
                  <td className="text-right">
                    {o.id !== u.oturumId && (
                      <EylemFormu eylem={oturumuKapat} onay={`${o.user.adSoyad} kullanıcısının oturumu kapatılsın mı?`}>
                        <input type="hidden" name="oturumId" value={o.id} />
                        <GonderButonu tur="tehlike" kucuk>Oturumu kapat</GonderButonu>
                      </EylemFormu>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}
