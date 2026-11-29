import Link from "next/link";
import { Plus } from "lucide-react";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { erisilebilirProjeler } from "@/modules/proje/service";
import { ProjeFormu } from "@/modules/proje/ProjeFormu";
import { prisma } from "@/lib/prisma";
import { PROJE_DURUM, tarihTR } from "@/lib/etiket";
import { Acilir, BosDurum, Kart, Rozet, SayfaBasligi, Tablo, butonSinifi } from "@/components/ui";

export const metadata = { title: "Projeler" };

export default async function ProjelerSayfasi() {
  const u = await sayfaYetkisi("proje:goruntule");
  const projeler = await erisilebilirProjeler(u);
  const yonetebilir = yetkiVar(u, "proje:yonet");
  const isverenler = yonetebilir ? await prisma.cari.findMany({ where: { tipler: { has: "ISVEREN" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }) : [];

  return (
    <>
      <SayfaBasligi baslik="Projeler" aciklama="Şantiyeler ve projeler" />
      {yonetebilir && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Proje</span>}>
            <ProjeFormu isverenler={isverenler} />
          </Acilir>
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {projeler.length === 0 ? (
          <div className="p-4"><BosDurum baslik="Proje yok" /></div>
        ) : (
          <Tablo>
            <thead><tr><th>Kod</th><th>Proje</th><th className="hidden md:table-cell">İşveren</th><th className="hidden sm:table-cell">Konum</th><th className="hidden lg:table-cell">Başlangıç</th><th>Durum</th></tr></thead>
            <tbody>
              {projeler.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap font-mono text-xs">{p.kod}</td>
                  <td><Link href={`/projeler/${p.id}`} className="font-medium text-marka-700 hover:underline">{p.ad}</Link></td>
                  <td className="hidden md:table-cell">{p.isveren?.unvan ?? "—"}</td>
                  <td className="hidden sm:table-cell">{[p.il, p.ilce].filter(Boolean).join(" / ") || "—"}</td>
                  <td className="hidden lg:table-cell">{tarihTR(p.baslangic)}</td>
                  <td><Rozet renk={PROJE_DURUM[p.durum].renk}>{PROJE_DURUM[p.durum].ad}</Rozet></td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}
