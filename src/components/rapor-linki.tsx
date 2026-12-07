import Link from "next/link";
import { FileBarChart } from "lucide-react";
import { butonSinifi } from "./ui";

/** Modül sayfalarındaki "Rapor" düğmesi (seçili günün ayı varsayılan aralık) */
export function RaporLinki({ projeId, tur, tarih }: { projeId: string; tur: string; tarih?: string }) {
  const q = tarih ? `?bas=${tarih.slice(0, 7)}-01&bit=${tarih}` : "";
  return <Link href={`/projeler/${projeId}/raporlar/${tur}${q}`} className={butonSinifi("ikincil")}><FileBarChart className="size-4" /> Rapor</Link>;
}
