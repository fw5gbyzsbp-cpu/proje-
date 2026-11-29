import { Plus, Search } from "lucide-react";
import { CariTipi, type Cari, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { cariKaydet } from "@/modules/cari/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Onay, Rozet, SayfaBasligi, Secim, butonSinifi } from "@/components/ui";
import { CARI_TIP } from "@/lib/etiket";

export const metadata = { title: "Cariler" };

export default async function Cariler({ searchParams }: { searchParams: Promise<{ q?: string; tip?: string }> }) {
  const { q, tip } = await searchParams;
  const u = await sayfaYetkisi("cari:goruntule");
  const yonet = yetkiVar(u, "cari:yonet");
  const where: Prisma.CariWhereInput = {
    deletedAt: null,
    ...(tip && tip in CariTipi ? { tipler: { has: tip as CariTipi } } : {}),
    ...(q ? { OR: [{ unvan: { contains: q, mode: "insensitive" } }, { kod: { contains: q, mode: "insensitive" } }, { vergiNo: { contains: q } }] } : {}),
  };
  const cariler = await prisma.cari.findMany({ where, orderBy: { unvan: "asc" }, take: 500 });

  return (
    <>
      <SayfaBasligi baslik="Cariler" aciklama="Tedarikçi, taşeron ve işveren kartları · muhasebe cari kodu ile eşleşir" />
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni Cari</span>}>
            <CariFormu />
          </Acilir>
        </Kart>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        <form className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <Girdi name="q" defaultValue={q} placeholder="Ünvan, kod veya vergi no…" className="flex-1" />
          <Secim name="tip" defaultValue={tip ?? ""} className="w-40"><option value="">Tüm tipler</option>{Object.entries(CARI_TIP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim>
          <button className={butonSinifi("ikincil")} aria-label="Ara"><Search className="size-4" /></button>
        </form>
        {cariler.length === 0 ? <div className="p-4"><BosDurum baslik="Cari bulunamadı" /></div> : (
          <ul className="divide-y divide-slate-100">
            {cariler.map((c) => (
              <li key={c.id} className="px-4 py-3">
                <details>
                  <summary className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">{c.kod}</span>
                    <span className="font-medium">{c.unvan}</span>
                    {c.tipler.map((t) => <Rozet key={t} renk={t === "TASERON" ? "turuncu" : t === "ISVEREN" ? "mavi" : "gri"}>{CARI_TIP[t]}</Rozet>)}
                    <span className="ml-auto text-xs text-slate-500">{[c.vergiNo && `VKN ${c.vergiNo}`, c.telefon].filter(Boolean).join(" · ")}</span>
                  </summary>
                  <div className="mt-3">{yonet ? <CariFormu cari={c} /> : <CariBilgi cari={c} />}</div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}

function CariBilgi({ cari }: { cari: Cari }) {
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-3">
      {[["Vergi dairesi", cari.vergiDairesi], ["Vergi no", cari.vergiNo], ["Telefon", cari.telefon], ["E-posta", cari.eposta], ["IBAN", cari.iban], ["Adres", cari.adres]].map(([k, v]) => (
        <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd>{v || "—"}</dd></div>
      ))}
    </dl>
  );
}

function CariFormu({ cari }: { cari?: Cari }) {
  return (
    <EylemFormu eylem={cariKaydet} sifirla={!cari} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cari && <input type="hidden" name="id" value={cari.id} />}
      <Alan etiket="Cari kodu" zorunlu ipucu="Muhasebedeki cari kod"><Girdi name="kod" defaultValue={cari?.kod} required /></Alan>
      <Alan etiket="Ünvan" zorunlu className="sm:col-span-1 lg:col-span-3"><Girdi name="unvan" defaultValue={cari?.unvan} required /></Alan>
      <div className="flex flex-wrap gap-x-4 sm:col-span-2 lg:col-span-4">
        {Object.entries(CARI_TIP).map(([k, v]) => <Onay key={k} name="tip" value={k} etiket={v} defaultChecked={cari?.tipler.includes(k as CariTipi)} />)}
      </div>
      <Alan etiket="Vergi dairesi"><Girdi name="vergiDairesi" defaultValue={cari?.vergiDairesi ?? ""} /></Alan>
      <Alan etiket="Vergi no (VKN)"><Girdi name="vergiNo" inputMode="numeric" maxLength={10} defaultValue={cari?.vergiNo ?? ""} /></Alan>
      <Alan etiket="TC kimlik no" ipucu="Şahıs firmaları için"><Girdi name="tcKimlikNo" inputMode="numeric" maxLength={11} defaultValue={cari?.tcKimlikNo ?? ""} /></Alan>
      <Alan etiket="Telefon"><Girdi name="telefon" type="tel" defaultValue={cari?.telefon ?? ""} /></Alan>
      <Alan etiket="E-posta"><Girdi name="eposta" type="email" defaultValue={cari?.eposta ?? ""} /></Alan>
      <Alan etiket="IBAN" className="lg:col-span-2"><Girdi name="iban" defaultValue={cari?.iban ?? ""} placeholder="TR00 0000 0000 0000 0000 0000 00" /></Alan>
      <Alan etiket="Muhasebe sistem ID"><Girdi name="disSistemId" defaultValue={cari?.disSistemId ?? ""} /></Alan>
      <Alan etiket="Adres" className="sm:col-span-2 lg:col-span-4"><Girdi name="adres" defaultValue={cari?.adres ?? ""} /></Alan>
      <div><GonderButonu>{cari ? "Kaydet" : "Ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}
