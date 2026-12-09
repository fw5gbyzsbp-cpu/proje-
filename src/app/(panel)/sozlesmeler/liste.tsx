import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BELGE_DURUM } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { SOZLESME_TIPI, sozlesmeOzetleri } from "@/modules/sozlesme/service";
import { BosDurum, Rozet, Tablo } from "@/components/ui";

/** Sözleşme tablosu (proje sayfası ve genel liste ortak) */
export async function SozlesmeListesi({ where, projeGoster, fiyat }: { where: Prisma.SozlesmeWhereInput; projeGoster?: boolean; fiyat: boolean }) {
  const liste = await prisma.sozlesme.findMany({
    where: { deletedAt: null, ...where },
    include: { cari: { select: { unvan: true } }, proje: { select: { ad: true } }, zeyilnameler: { select: { bedelFarki: true } } },
    orderBy: [{ createdAt: "desc" }],
  });
  if (!liste.length) return <BosDurum baslik="Henüz sözleşme yok" aciklama="İşveren, taşeron veya tedarikçi sözleşmesi ekleyin; hakedişler sözleşme kalemleri üzerinden hazırlanır." />;
  const ozet = await sozlesmeOzetleri(liste.map((s) => s.id));
  return (
    <Tablo>
      <thead>
        <tr><th>No</th><th>Taraf / konu</th>{projeGoster && <th>Proje</th>}<th>Tip</th><th>Durum</th>{fiyat && <><th className="text-right">Güncel bedel</th><th className="text-right">Hakediş (kümülatif)</th><th className="text-right">%</th></>}<th className="text-right">Hakediş</th></tr>
      </thead>
      <tbody className="rakam">
        {liste.map((s) => {
          const o = ozet.get(s.id)!;
          const bedel = d(s.sozlesmeBedeli).add(o.zeyilFark);
          const yuzde = bedel.gt(0) ? o.hakedisToplam.div(bedel).mul(100) : d(0);
          return (
            <tr key={s.id}>
              <td className="whitespace-nowrap"><Link href={`/sozlesmeler/${s.id}`} className="font-mono font-medium text-marka-700 hover:underline">{s.no}</Link></td>
              <td><div className="font-medium">{s.cari.unvan}</div><div className="text-xs text-slate-500">{s.konu}</div></td>
              {projeGoster && <td className="text-sm">{s.proje.ad}</td>}
              <td><Rozet renk={s.tip === "ISVEREN" ? "yesil" : "mavi"}>{SOZLESME_TIPI[s.tip].kisa}</Rozet></td>
              <td><Rozet renk={BELGE_DURUM[s.durum].renk}>{BELGE_DURUM[s.durum].ad}</Rozet></td>
              {fiyat && <>
                <td className="text-right">{formatPara(bedel)}</td>
                <td className="text-right">{formatPara(o.hakedisToplam)}</td>
                <td className="text-right">%{yuzde.toFixed(1)}</td>
              </>}
              <td className="text-right">{o.sonHakedisNo ? `${o.sonHakedisNo} adet` : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </Tablo>
  );
}
