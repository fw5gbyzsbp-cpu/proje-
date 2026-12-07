import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { erisilebilirProjeIdleri, oturumGerekli, yetkiVar } from "@/modules/yetki/guard";
import { talepleriGetir, TALEP_TIPI } from "@/modules/satinalma/service";
import { AsamaKutulari } from "@/components/asama-kutulari";
import { BosDurum, ButonLink, Kart, Rozet, SayfaBasligi, Secim, butonSinifi, clsx } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Satın Alma" };

const FILTRELER = [
  { kod: "acik", ad: "Açık talepler", fn: (a: string[]) => !["tamam", "red"].includes(a[5]) && a[0] !== "red" && a[1] !== "red" },
  { kod: "onay", ad: "Talep onayında", fn: (a: string[]) => a[1] === "aktif" },
  { kod: "teklif", ad: "Teklif / kıyas", fn: (a: string[]) => a[2] === "aktif" || a[3] === "aktif" },
  { kod: "siparis", ad: "Sipariş onayında", fn: (a: string[]) => a[4] === "aktif" },
  { kod: "teslim", ad: "Teslim bekleyen", fn: (a: string[]) => a[5] === "aktif" },
  { kod: "biten", ad: "Tamamlanan", fn: (a: string[]) => a[5] === "tamam" },
  { kod: "red", ad: "Red / iptal", fn: (a: string[]) => a.includes("red") },
] as const;

export default async function SatinAlma({ searchParams }: { searchParams: Promise<{ f?: string; projeId?: string }> }) {
  const q = await searchParams;
  const u = await oturumGerekli();
  if (!yetkiVar(u, "satinalma:talep") && !yetkiVar(u, "satinalma:yonet")) {
    const { redirect } = await import("next/navigation");
    redirect("/yetkisiz");
  }
  const idler = erisilebilirProjeIdleri(u);
  const projeFiltre: Prisma.SatinAlmaTalebiWhereInput = idler === "TUMU" ? {} : { projeId: { in: idler } };
  const [hepsi, projeler] = await Promise.all([
    talepleriGetir({ ...projeFiltre, ...(q.projeId ? { projeId: q.projeId } : {}) }),
    prisma.proje.findMany({ where: { deletedAt: null, durum: { notIn: ["IPTAL", "TAMAMLANDI"] }, ...(idler === "TUMU" ? {} : { id: { in: idler } }) }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
  ]);
  const durumlar = (t: (typeof hepsi)[number]) => t.asamalar.map((a) => a.durum);
  const aktif = FILTRELER.find((f) => f.kod === q.f) ?? FILTRELER[0];
  const liste = hepsi.filter((t) => aktif.fn(durumlar(t)));
  const url = (f: string) => `/satinalma?${new URLSearchParams({ f, ...(q.projeId ? { projeId: q.projeId } : {}) })}`;

  return (
    <>
      <SayfaBasligi baslik="Satın Alma" aciklama="Talep → onay → teklif → kıyas → sipariş → teslim" eylem={<>
        {q.projeId && <RaporLinki projeId={q.projeId} tur="satinalma" />}
        {yetkiVar(u, "satinalma:talep") && <ButonLink href={`/satinalma/yeni${q.projeId ? `?projeId=${q.projeId}` : ""}`} tur="birincil"><Plus className="size-4" /> Yeni talep</ButonLink>}
      </>} />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {FILTRELER.map((f) => {
          const n = hepsi.filter((t) => f.fn(durumlar(t))).length;
          return (
            <Link key={f.kod} href={url(f.kod)} data-sayac={f.kod} className={clsx("rounded-xl p-3 ring-1", f.kod === aktif.kod ? "bg-slate-900 text-white ring-slate-900" : "bg-white ring-slate-200 hover:ring-slate-400")}>
              <div className="rakam text-xl font-semibold">{n}</div>
              <div className={clsx("text-xs", f.kod === aktif.kod ? "text-slate-300" : "text-slate-500")}>{f.ad}</div>
            </Link>
          );
        })}
      </div>
      <form className="mb-3 flex gap-2">
        <input type="hidden" name="f" value={aktif.kod} />
        <Secim name="projeId" defaultValue={q.projeId ?? ""} className="max-w-xs"><option value="">Tüm projeler</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim>
        <button className={butonSinifi("ikincil")}>Filtrele</button>
      </form>
      <Kart govdeSinifi="p-0 sm:p-0">
        {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Bu filtrede talep yok" /></div> : (
          <ul className="divide-y divide-slate-100">
            {liste.map((t) => {
              const aktifAsama = t.asamalar.find((a) => a.durum === "aktif" || a.durum === "red") ?? t.asamalar[5];
              return (
                <li key={t.id}>
                  <Link href={`/satinalma/${t.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{t.no}</span>
                        <span className="truncate font-medium">{t.kalemler.slice(0, 2).map((k) => k.tanim).join(", ")}{t.kalemler.length > 2 ? ` +${t.kalemler.length - 2}` : ""}</span>
                        {t.aciliyet === 1 && <Rozet renk="kirmizi">Acil</Rozet>}
                        {t.tip !== "MALZEME" && <Rozet>{TALEP_TIPI[t.tip]}</Rozet>}
                      </div>
                      <div className="truncate text-xs text-slate-500">{t.proje.ad} · {tarihTR(t.talepTarihi)}{t.ihtiyacTarihi && ` · ihtiyaç ${tarihTR(t.ihtiyacTarihi)}`}{t.siparis && t.siparis.durum !== "IPTAL" && ` · ${t.siparis.no} ${formatPara(t.siparis.tutar)}`}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <AsamaKutulari asamalar={t.asamalar} kucuk />
                      <span className={clsx("text-xs", aktifAsama.durum === "red" ? "text-red-600" : aktifAsama.durum === "aktif" ? "text-amber-700" : "text-emerald-700")}>{aktifAsama.ad}: {aktifAsama.detay ?? ""}</span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Kart>
    </>
  );
}
