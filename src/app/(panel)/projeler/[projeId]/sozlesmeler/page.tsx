import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { sozlesmeOlustur } from "@/modules/sozlesme/actions";
import { SOZLESME_TIPI } from "@/modules/sozlesme/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Kart, SayfaBasligi, SayiGirdi, Secim, butonSinifi } from "@/components/ui";
import { SozlesmeListesi } from "../../../sozlesmeler/liste";

export const metadata = { title: "Sözleşmeler" };

export default async function ProjeSozlesmeleri({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId, "sozlesme:goruntule");
  const yonet = projeYetkisiVar(u, projeId, "sozlesme:yonet");
  const [cariler, ayar] = await Promise.all([
    prisma.cari.findMany({ where: { deletedAt: null }, select: { id: true, unvan: true, tipler: true }, orderBy: { unvan: "asc" } }),
    prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
  ]);
  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Sözleşme & Hakediş"
        aciklama="Sözleşme → yeşil defter (metraj) → hakediş. Taşeron hakedişine o taşeronun adam-gün puantajları ve kesintileri otomatik eklenir."
      />
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}>+ Yeni sözleşme</span>}>
            <EylemFormu eylem={sozlesmeOlustur} className="space-y-4">
              <input type="hidden" name="projeId" value={projeId} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Alan etiket="Sözleşme tipi" zorunlu>
                  <Secim name="tip" defaultValue="TASERON">{Object.entries(SOZLESME_TIPI).map(([k, v]) => <option key={k} value={k}>{v.ad}</option>)}</Secim>
                </Alan>
                <Alan etiket="Karşı taraf (cari)" zorunlu className="lg:col-span-2">
                  <Secim name="cariId" required defaultValue=""><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}</Secim>
                </Alan>
                <Alan etiket="Fiyat tipi"><Secim name="fiyatTipi"><option value="BIRIM_FIYAT">Birim fiyat</option><option value="GOTURU">Götürü</option><option value="KARMA">Karma</option></Secim></Alan>
                <Alan etiket="Konu" zorunlu className="sm:col-span-2"><Girdi name="konu" placeholder="Örn. Kaba inşaat kalıp-demir-beton işçiliği" required /></Alan>
                <Alan etiket="İmza tarihi"><Girdi type="date" name="imzaTarihi" /></Alan>
                <Alan etiket="Bitiş"><Girdi type="date" name="bitis" /></Alan>
                <Alan etiket="Kalemler" className="sm:col-span-2" ipucu="Sonradan elle de eklenebilir">
                  <Secim name="kaynak" defaultValue="bos">
                    <option value="bos">Boş başla (elle gireceğim)</option>
                    <option value="kesif">Bütçe keşfinden kopyala</option>
                    <option value="teklif">İşverene verilen tekliften kopyala</option>
                  </Secim>
                </Alan>
                <Alan etiket="Keşiften alınacak fiyat" className="sm:col-span-2">
                  <Secim name="fiyatKolonu" defaultValue="taseron">
                    <option value="taseron">Taşeron birim fiyatı</option><option value="iscilik">İşçilik birim fiyatı</option>
                    <option value="malzeme">Malzeme birim fiyatı</option><option value="makine">Makine birim fiyatı</option><option value="toplam">Toplam birim fiyat</option>
                  </Secim>
                </Alan>
                <Alan etiket="Götürü bedel (₺, KDV hariç)" ipucu="Kalem girilmezse esas alınır"><SayiGirdi name="sozlesmeBedeli" /></Alan>
                <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={String(ayar?.varsayilanKdv ?? 20)} /></Alan>
                <Alan etiket="Teminat kesintisi (%)"><SayiGirdi name="teminatOrani" placeholder="Örn. 5" /></Alan>
                <Alan etiket="Avans mahsup oranı (%)"><SayiGirdi name="avansMahsupOrani" placeholder="Örn. 10" /></Alan>
                <Alan etiket="Stopaj (%)" ipucu="Şahıs taşeronda %3/5"><SayiGirdi name="stopajOrani" /></Alan>
                <Alan etiket="KDV tevkifatı"><Secim name="tevkifatOrani"><option value="">Yok</option>{["2/10", "3/10", "4/10", "5/10", "7/10", "9/10"].map((t) => <option key={t}>{t}</option>)}</Secim></Alan>
              </div>
              <GonderButonu>Sözleşmeyi oluştur</GonderButonu>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0"><SozlesmeListesi where={{ projeId }} fiyat={projeYetkisiVar(u, projeId, "fiyat:goruntule")} /></Kart>
    </>
  );
}
