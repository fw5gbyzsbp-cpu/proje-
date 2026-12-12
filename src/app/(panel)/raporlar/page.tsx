import Link from "next/link";
import { FileBarChart, FileText, Inbox, Send } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import { erisilebilirProjeler } from "@/modules/proje/service";
import { BosDurum, Kart, Rozet, SayfaBasligi, butonSinifi, clsx } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Raporlar" };

export default async function Raporlar({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  const u = await oturumGerekli();
  const sekme = (await searchParams).sekme === "giden" ? "giden" : "gelen";
  const [gelen, giden, okunmamis, projeler] = await Promise.all([
    sekme === "gelen" ? prisma.raporGonderimi.findMany({ where: { aliciId: u.id }, include: { gonderen: { select: { adSoyad: true } } }, orderBy: { createdAt: "desc" }, take: 100 }) : [],
    sekme === "giden" ? prisma.raporGonderimi.findMany({ where: { gonderenId: u.id }, include: { alici: { select: { adSoyad: true } } }, orderBy: { createdAt: "desc" }, take: 100 }) : [],
    prisma.raporGonderimi.count({ where: { aliciId: u.id, okunduAt: null } }),
    erisilebilirProjeler(u),
  ]);
  const aktif = projeler.filter((p) => p.durum === "DEVAM_EDIYOR" && projeYetkisiVar(u, p.id, "proje:goruntule"));
  const bugun = new Date().toISOString().slice(0, 10);

  return (
    <>
      <SayfaBasligi baslik="Raporlar" gonder={false} aciklama="Size gönderilen raporlar, gönderdikleriniz ve projelerin rapor sayfaları. Her sayfanın sağ üstündeki Gönder düğmesiyle o sayfayı yöneticinize iletebilirsiniz." />

      {aktif.length > 0 && (
        <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {aktif.map((p) => (
            <Kart key={p.id} govdeSinifi="flex flex-col gap-3">
              <div><div className="text-xs text-slate-500">{p.kod}</div><div className="font-medium">{p.ad}</div></div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/projeler/${p.id}/gunluk-rapor?tarih=${bugun}`} className={butonSinifi("birincil", true)}><FileText className="size-3.5" /> Bugünün günlük raporu</Link>
                <Link href={`/projeler/${p.id}/raporlar`} className={butonSinifi("ikincil", true)}><FileBarChart className="size-3.5" /> Modül raporları</Link>
              </div>
            </Kart>
          ))}
        </div>
      )}

      <div className="mb-3 flex gap-1" role="tablist">
        <Link href="/raporlar" role="tab" aria-selected={sekme === "gelen"} className={clsx("inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium", sekme === "gelen" ? "bg-grafit-900 text-white" : "text-slate-600 hover:bg-slate-100")}><Inbox className="size-4" /> Gelen {okunmamis > 0 && <Rozet renk="sari">{okunmamis} yeni</Rozet>}</Link>
        <Link href="/raporlar?sekme=giden" role="tab" aria-selected={sekme === "giden"} className={clsx("inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium", sekme === "giden" ? "bg-grafit-900 text-white" : "text-slate-600 hover:bg-slate-100")}><Send className="size-4" /> Gönderdiklerim</Link>
      </div>

      {sekme === "gelen" ? (
        gelen.length === 0 ? <BosDurum baslik="Size gönderilmiş rapor yok" aciklama="Ekibiniz bir sayfayı ya da raporu size gönderdiğinde burada görünür." /> : (
          <ul className="space-y-2">
            {gelen.map((r) => (
              <li key={r.id} data-gelen-rapor={r.okunduAt ? "okundu" : "yeni"}>
                <a href={`/raporlar/ac/${r.id}`} className={clsx("block rounded-xl bg-white p-4 shadow-sm ring-1 hover:ring-marka-500", r.okunduAt ? "ring-slate-200" : "ring-marka-400")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={clsx("text-sm", !r.okunduAt && "font-semibold")}>{!r.okunduAt && <span className="mr-1.5 inline-block size-2 rounded-full bg-marka-500 align-middle" />}{r.baslik}</div>
                      {r.altBaslik && <div className="truncate text-xs text-slate-500">{r.altBaslik}</div>}
                    </div>
                    <div className="text-right text-xs text-slate-500">{r.gonderen.adSoyad}<br />{zamanTR(r.createdAt)}</div>
                  </div>
                  {r.ozet.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{r.ozet.slice(0, 6).map((o) => <span key={o} className="rounded-md bg-slate-50 px-2 py-0.5 text-xs text-slate-700 ring-1 ring-slate-200">{o}</span>)}</div>}
                  {r.not && <p className="mt-2 rounded-lg bg-marka-50 px-3 py-2 text-sm text-slate-800">{r.not}</p>}
                </a>
              </li>
            ))}
          </ul>
        )
      ) : (
        giden.length === 0 ? <BosDurum baslik="Henüz bir şey göndermediniz" aciklama="Herhangi bir sayfada sağ üstteki Gönder düğmesini kullanın." /> : (
          <ul className="space-y-2">
            {giden.map((r) => (
              <li key={r.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={r.href} className="text-sm font-medium hover:underline">{r.baslik}</Link>
                    {r.altBaslik && <div className="truncate text-xs text-slate-500">{r.altBaslik}</div>}
                  </div>
                  <div className="text-right text-xs text-slate-500">{r.alici.adSoyad} · {zamanTR(r.createdAt)}<br />{r.okunduAt ? <span className="text-emerald-700">Okundu {zamanTR(r.okunduAt)}</span> : "Okunmadı"}</div>
                </div>
                {r.not && <p className="mt-2 text-sm text-slate-600">Not: {r.not}</p>}
              </li>
            ))}
          </ul>
        )
      )}
    </>
  );
}
