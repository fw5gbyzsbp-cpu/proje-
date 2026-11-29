import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { kutuphaneKaydet } from "@/modules/poz/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, SayfaBasligi, SayiGirdi, Tablo, butonSinifi } from "@/components/ui";

export const metadata = { title: "Poz Kütüphanesi" };

export default async function PozKutuphaneleri() {
  const u = await sayfaYetkisi("poz:goruntule");
  const liste = await prisma.pozKutuphanesi.findMany({ include: { _count: { select: { pozlar: true } } }, orderBy: [{ yil: "desc" }, { ad: "asc" }] });
  return (
    <>
      <SayfaBasligi baslik="Poz Kütüphanesi" aciklama="Birim fiyat kütüphaneleri (ÇŞB, firma içi pozlar vb.)" />
      {yetkiVar(u, "poz:yonet") && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Kütüphane</span>}>
            <EylemFormu eylem={kutuphaneKaydet} className="grid gap-3 sm:grid-cols-4">
              <Alan etiket="Ad" zorunlu className="sm:col-span-2"><Girdi name="ad" placeholder="ÇŞB 2026 Birim Fiyatları" required /></Alan>
              <Alan etiket="Yıl"><SayiGirdi name="yil" placeholder="2026" /></Alan>
              <Alan etiket="Açıklama"><Girdi name="aciklama" /></Alan>
              <div><GonderButonu>Oluştur</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Kütüphane yok" /></div> : (
          <Tablo>
            <thead><tr><th>Kütüphane</th><th>Yıl</th><th className="text-right">Poz sayısı</th><th className="hidden sm:table-cell">Açıklama</th></tr></thead>
            <tbody>
              {liste.map((k) => (
                <tr key={k.id} className="hover:bg-slate-50">
                  <td><Link href={`/poz-kutuphanesi/${k.id}`} className="font-medium text-marka-700 hover:underline">{k.ad}</Link></td>
                  <td>{k.yil ?? "—"}</td>
                  <td className="rakam text-right">{k._count.pozlar}</td>
                  <td className="hidden sm:table-cell text-slate-600">{k.aciklama ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}
