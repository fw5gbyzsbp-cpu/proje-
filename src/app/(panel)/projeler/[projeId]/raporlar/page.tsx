import Link from "next/link";
import { FileBarChart } from "lucide-react";
import { oturumGerekli } from "@/modules/yetki/guard";
import { projeVeSirket, raporYetkisi } from "@/modules/rapor/erisim";
import { RAPORLAR } from "@/modules/rapor/tanimlar";
import { Kart, SayfaBasligi } from "@/components/ui";

export const metadata = { title: "Raporlar" };

export default async function Raporlar({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const u = await oturumGerekli();
  const { proje } = await projeVeSirket(projeId);
  const turler = Object.entries(RAPORLAR).filter(([t]) => raporYetkisi(u, projeId, t));
  return (
    <>
      <SayfaBasligi ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>} baslik="Raporlar" aciklama="Tarih aralığı seçip ekranda görün, Excel indirin veya yazdırın. İşverene giden kopyada fiyatları gizleyebilirsiniz." />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {turler.map(([tur, t]) => (
          <Link key={tur} href={`/projeler/${projeId}/raporlar/${tur}`}>
            <Kart className="h-full hover:ring-marka-500" govdeSinifi="flex items-start gap-3">
              <FileBarChart className="mt-0.5 size-5 shrink-0 text-marka-600" />
              <div><div className="font-medium">{t.baslik}</div><div className="text-xs text-slate-500">{t.aciklama}</div></div>
            </Kart>
          </Link>
        ))}
      </div>
    </>
  );
}
