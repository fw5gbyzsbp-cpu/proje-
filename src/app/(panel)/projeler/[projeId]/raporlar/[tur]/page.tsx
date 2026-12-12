import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import { projeVeSirket, raporYetkisi } from "@/modules/rapor/erisim";
import { grupla, RAPORLAR, raporAraligi, type Satir, type Sutun } from "@/modules/rapor/tanimlar";
import { YazdirButonu } from "@/components/yazdir-butonu";
import { RaporGonder } from "@/components/rapor-gonder";
import { BosDurum, Girdi, Kart, Onay, butonSinifi, clsx } from "@/components/ui";
import { tarihTR, zamanTR } from "@/lib/etiket";
import { formatMiktar, formatPara } from "@/lib/para";

export default async function Rapor({ params, searchParams }: { params: Promise<{ projeId: string; tur: string }>; searchParams: Promise<{ bas?: string; bit?: string; fiyatsiz?: string }> }) {
  const { projeId, tur } = await params;
  const q = await searchParams;
  const tanim = RAPORLAR[tur];
  if (!tanim) notFound();
  const u = await oturumGerekli();
  if (!raporYetkisi(u, projeId, tur)) redirect("/yetkisiz");
  const { proje, sirket } = await projeVeSirket(projeId);
  const { basStr, bitStr, bas, bit } = raporAraligi(q.bas, q.bit);
  // Fiyat görme yetkisi yoksa fiyatlar her zaman gizli
  const fiyatGoster = projeYetkisiVar(u, projeId, "fiyat:goruntule") && q.fiyatsiz !== "1";
  const veri = await tanim.getir(projeId, bas, bit);
  const sutunlar = tanim.sutunlar.filter((s) => fiyatGoster || !s.fiyat);
  const gruplar = grupla(veri.satirlar, tanim.grupla);
  const topla = (l: Satir[], s: Sutun) => l.reduce((t, r) => t + Number(r[s.anahtar] ?? 0), 0);
  const hucre = (s: Sutun, v: Satir[string]) => v === null || v === undefined || v === "" ? "" : s.tip === "tarih" ? tarihTR(v as Date) : s.tip === "para" ? formatPara(v as number) : s.tip === "miktar" ? formatMiktar(v as number) : String(v);
  const excel = `/api/rapor/${tur}?${new URLSearchParams({ projeId, bas: basStr, bit: bitStr, ...(fiyatGoster ? {} : { fiyatsiz: "1" }) })}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <div className="text-xs text-slate-500"><Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link> / <Link href={`/projeler/${projeId}/raporlar`} className="hover:underline">Raporlar</Link></div>
          <h1 className="text-xl font-semibold">{tanim.baslik}</h1>
        </div>
        <form className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-600">Başlangıç<Girdi type="date" name="bas" defaultValue={basStr} className="mt-1" /></label>
          <label className="text-xs text-slate-600">Bitiş<Girdi type="date" name="bit" defaultValue={bitStr} className="mt-1" /></label>
          {projeYetkisiVar(u, projeId, "fiyat:goruntule") && <Onay name="fiyatsiz" value="1" etiket="Fiyatları gizle (işveren kopyası)" defaultChecked={q.fiyatsiz === "1"} />}
          <button className={butonSinifi("birincil")}>Göster</button>
        </form>
      </div>
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <a href={excel} className={butonSinifi("ikincil")}><FileSpreadsheet className="size-4" /> Excel indir</a>
        <YazdirButonu />
        <RaporGonder />
      </div>

      <Kart govdeSinifi="p-0 sm:p-0 print:p-0" className="print:shadow-none print:ring-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-base font-bold">{sirket?.unvan}</div>
              <div className="text-xs text-slate-500">{[sirket?.adres, sirket?.telefon].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="text-right text-xs text-slate-500">Düzenleme: {zamanTR(new Date())}<br />Hazırlayan: {u.adSoyad}</div>
          </div>
          <h2 className="mt-3 text-lg font-semibold">{tanim.baslik}</h2>
          <div data-ozet="Dönem" className="text-sm text-slate-600">{proje.ad} ({proje.kod}){proje.isveren && ` · İşveren: ${proje.isveren.unvan}`} · <span data-ozet-deger>{tarihTR(bas)} – {tarihTR(bit)}</span></div>
          <div className="mt-3 flex flex-wrap gap-2">
            {veri.ozet.filter((o) => fiyatGoster || !o.fiyat).map((o) => <div key={o.etiket} data-ozet={o.etiket} className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs ring-1 ring-slate-200"><span className="text-slate-500">{o.etiket}: </span><b data-ozet-deger className="rakam">{o.deger}</b></div>)}
          </div>
        </div>
        {veri.satirlar.length === 0 ? <div className="p-5"><BosDurum baslik="Bu tarih aralığında kayıt yok" /></div> : (
          <div className="overflow-x-auto">
            <table className="rakam min-w-full text-xs print:text-[10px] [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-2">
              <thead className="bg-slate-50 text-left text-slate-500"><tr>{sutunlar.map((s) => <th key={s.anahtar} className={clsx("font-medium", ["para", "miktar"].includes(s.tip) && "text-right")}>{s.baslik}</th>)}</tr></thead>
              <tbody>
                {gruplar.map((g) => (
                  <GrupSatirlari key={g.ad} ad={`${tanim.grupEtiketi}: ${g.ad}`} satirlar={g.satirlar} sutunlar={sutunlar} hucre={hucre} topla={topla} />
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-300 font-semibold">
                <tr data-genel-toplam>
                  {sutunlar.map((s, i) => <td key={s.anahtar} className={clsx(["para", "miktar"].includes(s.tip) && "text-right whitespace-nowrap")}>{i === 0 ? `GENEL TOPLAM (${veri.satirlar.length} satır)` : s.toplam ? hucre(s, topla(veri.satirlar, s)) : ""}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="hidden grid-cols-3 gap-8 px-5 pt-14 pb-6 text-center text-xs print:grid">
          <div className="border-t border-slate-400 pt-1">Hazırlayan</div><div className="border-t border-slate-400 pt-1">Kontrol eden</div><div className="border-t border-slate-400 pt-1">Onaylayan</div>
        </div>
      </Kart>
    </>
  );
}

function GrupSatirlari({ ad, satirlar, sutunlar, hucre, topla }: { ad: string; satirlar: Satir[]; sutunlar: Sutun[]; hucre: (s: Sutun, v: Satir[string]) => string; topla: (l: Satir[], s: Sutun) => number }) {
  return (
    <>
      <tr className="bg-marka-50/60 break-inside-avoid"><td colSpan={sutunlar.length} className="font-semibold">{ad}</td></tr>
      {satirlar.map((r, i) => (
        <tr key={i} className="border-t border-slate-100">
          {sutunlar.map((s) => <td key={s.anahtar} className={clsx(["para", "miktar"].includes(s.tip) && "text-right whitespace-nowrap", typeof r[s.anahtar] === "number" && (r[s.anahtar] as number) < 0 && "text-red-600")}>{hucre(s, r[s.anahtar])}</td>)}
        </tr>
      ))}
      <tr className="border-t border-slate-200 font-medium text-slate-700" data-ara-toplam>
        {sutunlar.map((s, i) => <td key={s.anahtar} className={clsx(["para", "miktar"].includes(s.tip) && "text-right whitespace-nowrap")}>{i === 0 ? "Ara toplam" : s.toplam ? hucre(s, topla(satirlar, s)) : ""}</td>)}
      </tr>
    </>
  );
}
