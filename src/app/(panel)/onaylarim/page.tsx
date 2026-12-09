import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { oturumGerekli } from "@/modules/yetki/guard";
import { BELGE_TIPI_AD, bekleyenOnaylar } from "@/modules/onay/service";
import { onayKarari } from "@/modules/satinalma/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { BosDurum, Girdi, Kart, Rozet, SayfaBasligi } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Onay Bekleyenler" };

export default async function Onaylarim() {
  const u = await oturumGerekli();
  const liste = await bekleyenOnaylar(u);
  const siparisler = await prisma.siparis.findMany({ where: { id: { in: liste.filter((x) => x.belgeTipi === "SIPARIS").map((x) => x.belgeId) } }, select: { id: true, talepId: true } });
  const projeler = await prisma.proje.findMany({ where: { id: { in: liste.map((x) => x.projeId).filter((x): x is string => !!x) } }, select: { id: true, ad: true } });
  const hakedisler = await prisma.hakedis.findMany({ where: { id: { in: liste.filter((x) => x.belgeTipi === "HAKEDIS").map((x) => x.belgeId) } }, select: { id: true, sozlesmeId: true } });
  const bag = (x: (typeof liste)[number]) => {
    if (x.belgeTipi === "SATIN_ALMA_TALEBI") return `/satinalma/${x.belgeId}`;
    if (x.belgeTipi === "SIPARIS") return `/satinalma/${siparisler.find((s) => s.id === x.belgeId)?.talepId}`;
    if (x.belgeTipi === "SOZLESME") return `/sozlesmeler/${x.belgeId}`;
    if (x.belgeTipi === "HAKEDIS") return `/sozlesmeler/${hakedisler.find((h) => h.id === x.belgeId)?.sozlesmeId}/hakedis/${x.belgeId}`;
    return "#";
  };

  return (
    <>
      <SayfaBasligi baslik="Onay Bekleyenler" aciklama="Onayınızı bekleyen talepler ve siparişler. Ayrıntı için satıra tıklayın; hızlı onay için düğmeleri kullanın." />
      <Kart govdeSinifi="p-0 sm:p-0">
        {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Onayınızı bekleyen bir şey yok 🎉" /></div> : (
          <ul className="divide-y divide-slate-100">
            {liste.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link href={bag(x)} className="min-w-0 flex-1 hover:underline">
                  <div className="flex flex-wrap items-center gap-2"><Rozet renk={x.belgeTipi === "SIPARIS" ? "turuncu" : "mavi"}>{BELGE_TIPI_AD[x.belgeTipi] ?? x.belgeTipi}</Rozet><span className="font-medium">{x.ozet}</span></div>
                  <div className="text-xs text-slate-500">{projeler.find((p) => p.id === x.projeId)?.ad} · {zamanTR(x.createdAt)} · adım {x.mevcutSira}: {x.adim.role?.ad}{x.tutar && Number(x.tutar) ? ` · ${formatPara(x.tutar)} + KDV` : ""}</div>
                </Link>
                <EylemFormu eylem={onayKarari} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="onayTalebiId" value={x.id} />
                  <Girdi name="aciklama" placeholder="Not (ret için zorunlu)" className="!min-h-9 w-48 text-xs" />
                  <GonderButonu name="karar" value="ONAYLANDI" kucuk><CheckCircle2 className="size-3.5" /> Onayla</GonderButonu>
                  <GonderButonu name="karar" value="REDDEDILDI" tur="tehlike" kucuk><XCircle className="size-3.5" /> Reddet</GonderButonu>
                </EylemFormu>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}
