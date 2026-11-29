import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { ButonLink, Girdi, Kart, SayfaBasligi, Tablo, butonSinifi } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Değişiklik Geçmişi" };

export default async function Denetim({ searchParams }: { searchParams: Promise<{ varlik?: string; s?: string }> }) {
  await sayfaYetkisi("audit:goruntule");
  const { varlik, s } = await searchParams;
  const sayfa = Math.max(1, Number(s) || 1);
  const kayitlar = await prisma.auditLog.findMany({
    where: varlik ? { varlik: { contains: varlik, mode: "insensitive" } } : {},
    include: { user: { select: { adSoyad: true } } },
    orderBy: { zaman: "desc" },
    take: 51,
    skip: (sayfa - 1) * 50,
  });
  return (
    <>
      <SayfaBasligi baslik="Değişiklik Geçmişi" aciklama="Tüm kayıt değişiklikleri önceki ve sonraki değerleriyle saklanır." />
      <Kart govdeSinifi="p-0 sm:p-0">
        <form className="flex gap-2 border-b border-slate-100 p-3">
          <Girdi name="varlik" defaultValue={varlik} placeholder="Kayıt türü (ör. KesifKalemi, User, Poz)" />
          <button className={butonSinifi("ikincil")}>Filtrele</button>
        </form>
        <Tablo>
          <thead><tr><th>Zaman</th><th>Kullanıcı</th><th>İşlem</th><th>Kayıt</th><th>Detay</th></tr></thead>
          <tbody>
            {kayitlar.slice(0, 50).map((k) => (
              <tr key={String(k.id)}>
                <td className="whitespace-nowrap text-xs">{zamanTR(k.zaman)}</td>
                <td>{k.user?.adSoyad ?? "Sistem"}</td>
                <td><code className="text-xs">{k.islem}</code></td>
                <td className="text-xs">{k.varlik} <span className="font-mono text-slate-400">{k.varlikId.slice(0, 8)}</span></td>
                <td>
                  {(k.onceki || k.sonraki) && (
                    <details>
                      <summary className="text-xs text-marka-700">Göster</summary>
                      <pre className="mt-2 max-w-xl overflow-x-auto rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify({ onceki: k.onceki, sonraki: k.sonraki }, null, 2)}</pre>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Tablo>
        <div className="flex justify-end gap-2 border-t border-slate-100 p-3">
          {sayfa > 1 && <ButonLink kucuk href={`?${new URLSearchParams({ ...(varlik ? { varlik } : {}), s: String(sayfa - 1) })}`}>Önceki</ButonLink>}
          {kayitlar.length > 50 && <ButonLink kucuk href={`?${new URLSearchParams({ ...(varlik ? { varlik } : {}), s: String(sayfa + 1) })}`}>Sonraki</ButonLink>}
        </div>
      </Kart>
    </>
  );
}
