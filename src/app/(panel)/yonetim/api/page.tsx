import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { API_KAPSAMLARI } from "@/modules/api/kaynaklar";
import { apiAnahtariIptal } from "@/modules/api/actions";
import { EylemFormu } from "@/components/form";
import { BosDurum, Kart, Rozet, SayfaBasligi, Tablo } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";
import { AnahtarFormu } from "./anahtar-formu";

export const metadata = { title: "API Anahtarları" };
const KAYNAK = [["projeler", "proje:read"], ["cariler", "cari:read"], ["faturalar", "fatura:read"], ["hakedisler", "hakedis:read"], ["finans-hareketleri", "finans:read"], ["maliyet", "maliyet:read"], ["puantaj", "puantaj:read"]];

export default async function ApiAnahtarlari() {
  await sayfaYetkisi("ayar:yonet");
  const h = await headers();
  const kok = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  const liste = await prisma.apiAnahtari.findMany({ orderBy: [{ iptal: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }] });
  return (
    <>
      <SayfaBasligi baslik="API Anahtarları" aciklama="Muhasebe programı, Power BI / Excel veya kendi yazılımınız Kalibre verilerini okuyabilsin. Anahtarlar yalnızca okuma yapar." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Kart baslik="Yeni anahtar"><AnahtarFormu kapsamlar={Object.entries(API_KAPSAMLARI)} /></Kart>
        <Kart baslik="Nasıl kullanılır?">
          <div className="space-y-2 text-sm">
            <p>Her isteğe anahtarı başlık olarak ekleyin:</p>
            <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">{`curl -H "Authorization: Bearer klb_…" \\\n  "${kok}/api/v1/faturalar?bas=2026-11-01&bit=2026-11-30"`}</pre>
            <p>Parametreler: <code>limit</code> (en çok 500), <code>sonra</code> (sayfalama), <code>projeId</code>, <code>bas</code>/<code>bit</code> (tarih), <code>degisen</code> (bu tarihten sonra değişenler).</p>
            <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">{KAYNAK.map(([k, y]) => <li key={k}><code>/api/v1/{k}</code> <span className="text-slate-400">({y})</span></li>)}</ul>
          </div>
        </Kart>
        <Kart baslik="Anahtarlar" className="lg:col-span-2" govdeSinifi="p-0 sm:p-0">
          {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Anahtar yok" /></div> : (
            <Tablo>
              <thead><tr><th>Ad</th><th>Anahtar</th><th>Yetkiler</th><th>Son kullanım</th><th>Durum</th><th /></tr></thead>
              <tbody>
                {liste.map((k) => (
                  <tr key={k.id} data-api-anahtar={k.ad}>
                    <td className="font-medium">{k.ad}<div className="text-xs text-slate-500">{zamanTR(k.createdAt)}</div></td>
                    <td><code className="text-xs">{k.onEk}…</code></td>
                    <td className="text-xs">{k.yetkiler.map((y) => API_KAPSAMLARI[y as keyof typeof API_KAPSAMLARI] ?? y).join(", ")}</td>
                    <td className="text-xs">{zamanTR(k.sonKullanim)}</td>
                    <td>{k.iptal ? <Rozet renk="kirmizi">İptal</Rozet> : <Rozet renk="yesil">Aktif</Rozet>}</td>
                    <td className="text-right">{!k.iptal && (
                      <EylemFormu eylem={apiAnahtariIptal} mesajGizle onay={`${k.ad} anahtarı iptal edilsin mi? Bu anahtarı kullanan entegrasyon çalışmaz.`} className="inline">
                        <input type="hidden" name="id" value={k.id} />
                        <button className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50">İptal et</button>
                      </EylemFormu>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>
      </div>
    </>
  );
}
