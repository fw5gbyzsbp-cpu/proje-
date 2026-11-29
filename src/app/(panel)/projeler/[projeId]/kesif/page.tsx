import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { kesifOlustur } from "@/modules/kesif/actions";
import { agacKur, toplamBilesen } from "@/modules/kesif/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Rozet, SayfaBasligi, Tablo, butonSinifi } from "@/components/ui";
import { BELGE_DURUM, tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Keşifler" };

export default async function KesifListesi({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId, "kesif:goruntule");
  const yonet = projeYetkisiVar(u, projeId, "kesif:yonet");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const kesifler = await prisma.kesif.findMany({
    where: { projeId },
    include: { revizyonlar: { orderBy: { revizyonNo: "desc" }, include: { kalemler: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Keşif ve Bütçe"
        aciklama="Her keşfin onaylı revizyonu proje bütçesini oluşturur."
      />
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Keşif</span>}>
            <EylemFormu eylem={kesifOlustur} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="projeId" value={projeId} />
              <Alan etiket="Keşif adı" zorunlu><Girdi name="ad" placeholder="Örn. Kaba İnşaat Keşfi" required /></Alan>
              <Alan etiket="Açıklama" className="sm:col-span-2"><Girdi name="aciklama" /></Alan>
              <div><GonderButonu>Oluştur (Rev-0)</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {kesifler.length === 0 ? (
          <div className="p-4"><BosDurum baslik="Henüz keşif yok" /></div>
        ) : (
          <Tablo>
            <thead><tr><th>Keşif</th><th>Son revizyon</th><th>Geçerli bütçe</th>{fiyat && <th className="text-right">Bütçe tutarı</th>}<th className="hidden sm:table-cell">Oluşturma</th></tr></thead>
            <tbody>
              {kesifler.map((k) => {
                const son = k.revizyonlar[0];
                const gecerli = k.revizyonlar.find((r) => r.gecerliButce);
                return (
                  <tr key={k.id} className="hover:bg-slate-50">
                    <td><Link href={`/projeler/${projeId}/kesif/${k.id}`} className="font-medium text-marka-700 hover:underline">{k.ad}</Link></td>
                    <td>{son && <span className="inline-flex items-center gap-2">Rev-{son.revizyonNo} <Rozet renk={BELGE_DURUM[son.durum].renk}>{BELGE_DURUM[son.durum].ad}</Rozet></span>}</td>
                    <td>{gecerli ? `Rev-${gecerli.revizyonNo}` : <span className="text-slate-400">Yok</span>}</td>
                    {fiyat && <td className="rakam text-right">{gecerli ? formatPara(toplamBilesen(agacKur(gecerli.kalemler)).toplam) : "—"}</td>}
                    <td className="hidden sm:table-cell">{tarihTR(k.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}
