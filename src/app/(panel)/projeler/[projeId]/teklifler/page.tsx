import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { TeklifFormu } from "@/modules/teklif/TeklifFormu";
import { teklifSecenekleri } from "@/modules/teklif/veri";
import { karMarji } from "@/modules/teklif/hesap";
import { Acilir, BosDurum, ButonLink, Kart, Rozet, SayfaBasligi, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { TEKLIF_DURUM, tarihTR } from "@/lib/etiket";
import { d, formatPara, formatYuzde } from "@/lib/para";

export const metadata = { title: "Teklifler" };

export default async function Teklifler({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId, "teklif:goruntule");
  const yonet = projeYetkisiVar(u, projeId, "teklif:yonet");
  const [teklifler, secenek, ayar] = await Promise.all([
    prisma.projeTeklifi.findMany({ where: { projeId }, orderBy: { teklifNo: "desc" } }),
    yonet ? teklifSecenekleri(projeId) : null,
    prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
  ]);
  const acik = teklifler.find((t) => t.durum === "TASLAK" || t.durum === "GONDERILDI");

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Teklifler"
        aciklama="Teklif bedeli = (doğrudan maliyet + dolaylı maliyet + risk) × (1 + kâr) − indirim"
        eylem={<ButonLink href={`/projeler/${projeId}/dolayli`}>Dolaylı maliyetler</ButonLink>}
      />
      {yonet && secenek && (
        <Kart className="mb-5">
          {acik ? (
            <Uyari>Teklif-{acik.teklifNo} {acik.durum === "TASLAK" ? "taslak durumda" : "işverende"}. Yeni teklif için önce onu sonuçlandırın; fiyat revizyonu istenirse sistem yeni teklif numarasını otomatik açar.</Uyari>
          ) : secenek.kesifler.length === 0 ? (
            <Uyari tur="uyari">Teklif için önce <Link className="underline" href={`/projeler/${projeId}/kesif`}>keşif</Link> oluşturun.</Uyari>
          ) : (
            <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Teklif</span>}>
              <TeklifFormu projeId={projeId} kesifler={secenek.kesifler} planlar={secenek.planlar} varsayilanKdv={String(ayar?.varsayilanKdv ?? 20)} />
            </Acilir>
          )}
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        {teklifler.length === 0 ? <div className="p-4"><BosDurum baslik="Henüz teklif yok" aciklama={yonet ? "Yukarıdaki “+ Yeni Teklif” düğmesine basın; keşif ve dolaylı maliyetler hazır seçili gelir, “Teklifi hesapla” ile teklif oluşur." : undefined} /></div> : (
          <Tablo>
            <thead><tr><th>Teklif</th><th>Tarih</th><th>Durum</th><th className="text-right">Toplam maliyet</th><th className="text-right">Teklif bedeli</th><th className="text-right">Kâr marjı</th><th className="hidden lg:table-cell">İşveren geri bildirimi</th></tr></thead>
            <tbody className="rakam">
              {teklifler.map((t) => {
                const maliyet = d(t.dogrudanMaliyet).add(t.dolayliMaliyet).add(t.riskTutari);
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td><Link href={`/projeler/${projeId}/teklifler/${t.id}`} className="font-medium text-marka-700 hover:underline">Teklif-{t.teklifNo}</Link></td>
                    <td>{tarihTR(t.tarih)}</td>
                    <td><Rozet renk={TEKLIF_DURUM[t.durum].renk}>{TEKLIF_DURUM[t.durum].ad}</Rozet></td>
                    <td className="text-right">{formatPara(maliyet)}</td>
                    <td className="text-right font-medium">{formatPara(t.teklifBedeli)}</td>
                    <td className="text-right">{formatYuzde(karMarji(d(t.karTutari), d(t.teklifBedeli)))}</td>
                    <td className="hidden max-w-xs truncate text-slate-600 lg:table-cell">{t.isverenGeriBildirim ?? ""}</td>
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
