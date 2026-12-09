import { sayfaYetkisi, erisilebilirProjeIdleri, yetkiVar } from "@/modules/yetki/guard";
import { Kart, SayfaBasligi } from "@/components/ui";
import { SozlesmeListesi } from "./liste";

export const metadata = { title: "Sözleşme & Hakediş" };

export default async function Sozlesmeler() {
  const u = await sayfaYetkisi("sozlesme:goruntule");
  const p = erisilebilirProjeIdleri(u);
  return (
    <>
      <SayfaBasligi baslik="Sözleşme & Hakediş" aciklama="Tüm projelerdeki işveren, taşeron ve tedarik sözleşmeleri. Yeni sözleşme proje sayfasından eklenir." />
      <Kart govdeSinifi="p-0 sm:p-0">
        <SozlesmeListesi where={p === "TUMU" ? {} : { projeId: { in: p } }} projeGoster fiyat={yetkiVar(u, "fiyat:goruntule")} />
      </Kart>
    </>
  );
}
