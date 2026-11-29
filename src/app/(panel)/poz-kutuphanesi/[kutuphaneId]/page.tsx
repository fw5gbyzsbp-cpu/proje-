import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, FileUp, Pencil, Plus, Search } from "lucide-react";
import type { Poz, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { pozIceAktar, pozKaydet } from "@/modules/poz/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, ButonLink, Girdi, Kart, Onay, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi } from "@/components/ui";
import { BIRIM_ETIKET, BIRIMLER } from "@/lib/birim";
import { formatPara } from "@/lib/para";

const SAYFA = 100;

export default async function PozListesi({ params, searchParams }: { params: Promise<{ kutuphaneId: string }>; searchParams: Promise<{ q?: string; s?: string; duzenle?: string }> }) {
  const { kutuphaneId } = await params;
  const { q, s, duzenle } = await searchParams;
  const u = await sayfaYetkisi("poz:goruntule");
  const kutuphane = await prisma.pozKutuphanesi.findUnique({ where: { id: kutuphaneId } });
  if (!kutuphane) notFound();
  const yonet = yetkiVar(u, "poz:yonet");
  const fiyat = yetkiVar(u, "fiyat:goruntule");
  const sayfa = Math.max(1, Number(s) || 1);
  const where: Prisma.PozWhereInput = {
    kutuphaneId,
    ...(q ? { OR: [{ pozNo: { contains: q, mode: "insensitive" } }, { tanim: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [pozlar, adet, duzenlenen] = await Promise.all([
    prisma.poz.findMany({ where, orderBy: { pozNo: "asc" }, take: SAYFA, skip: (sayfa - 1) * SAYFA }),
    prisma.poz.count({ where }),
    duzenle ? prisma.poz.findFirst({ where: { id: duzenle, kutuphaneId } }) : null,
  ]);
  const base = `/poz-kutuphanesi/${kutuphaneId}`;
  const link = (p: number) => `${base}?${new URLSearchParams({ ...(q ? { q } : {}), s: String(p) })}`;

  return (
    <>
      <SayfaBasligi ust={<Link href="/poz-kutuphanesi" className="hover:underline">Poz Kütüphanesi</Link>} baslik={kutuphane.ad} aciklama={`${adet} poz`} />
      {yonet && (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          <Kart>
            <Acilir acik={!!duzenlenen} ozet={<span className={butonSinifi("birincil")}>{duzenlenen ? <><Pencil className="size-4" /> {duzenlenen.pozNo} düzenleniyor</> : <><Plus className="size-4" /> Poz ekle</>}</span>}>
              <PozFormu key={duzenlenen?.id ?? "yeni"} kutuphaneId={kutuphaneId} poz={duzenlenen ?? undefined} />
              {duzenlenen && <ButonLink href={base} kucuk tur="hayalet" className="mt-2">Vazgeç</ButonLink>}
            </Acilir>
          </Kart>
          <Kart>
            <Acilir ozet={<span className={butonSinifi("ikincil")}><FileUp className="size-4" /> Excel&apos;den içe aktar</span>}>
              <EylemFormu eylem={pozIceAktar} className="space-y-3" sifirla>
                <input type="hidden" name="kutuphaneId" value={kutuphaneId} />
                <p className="text-sm text-slate-600">Sütunlar: <b>Poz No, Tanım, Birim, Birim Fiyat</b>; isteğe bağlı <b>Malzeme, İşçilik, Taşeron, Makine</b>. Aynı poz no varsa güncellenir.</p>
                <Girdi type="file" name="dosya" accept=".xlsx" required className="file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1" />
                <div className="flex flex-wrap gap-2">
                  <GonderButonu>İçe aktar</GonderButonu>
                  <a href="/api/poz-sablon" download className={butonSinifi("hayalet")}><Download className="size-4" /> Şablonu indir</a>
                </div>
              </EylemFormu>
            </Acilir>
          </Kart>
        </div>
      )}
      <Kart govdeSinifi="p-0 sm:p-0">
        <form className="flex gap-2 border-b border-slate-100 p-3" action={base}>
          <Girdi name="q" defaultValue={q} placeholder="Poz no veya tanım ara…" />
          <button className={butonSinifi("ikincil")} aria-label="Ara"><Search className="size-4" /></button>
        </form>
        {pozlar.length === 0 ? <div className="p-4"><BosDurum baslik={q ? "Sonuç yok" : "Bu kütüphanede poz yok"} /></div> : (
          <Tablo>
            <thead>
              <tr><th>Poz No</th><th className="min-w-64">Tanım</th><th>Birim</th>
                {fiyat && <><th className="text-right">Birim Fiyat</th><th className="hidden text-right lg:table-cell">Malzeme</th><th className="hidden text-right lg:table-cell">İşçilik</th><th className="hidden text-right lg:table-cell">Taşeron</th><th className="hidden text-right lg:table-cell">Makine</th></>}
                {yonet && <th />}</tr>
            </thead>
            <tbody className="rakam">
              {pozlar.map((p) => (
                <tr key={p.id} className={p.aktif ? "" : "text-slate-400"}>
                  <td className="whitespace-nowrap font-mono text-xs">{p.pozNo}</td>
                  <td>{p.tanim} {!p.aktif && <Rozet>pasif</Rozet>}</td>
                  <td>{BIRIM_ETIKET[p.birim]}</td>
                  {fiyat && <>
                    <td className="text-right font-medium">{formatPara(p.birimFiyat, p.paraBirimi)}</td>
                    <td className="hidden text-right text-slate-600 lg:table-cell">{formatPara(p.malzemeFiyat, p.paraBirimi)}</td>
                    <td className="hidden text-right text-slate-600 lg:table-cell">{formatPara(p.iscilikFiyat, p.paraBirimi)}</td>
                    <td className="hidden text-right text-slate-600 lg:table-cell">{formatPara(p.taseronFiyat, p.paraBirimi)}</td>
                    <td className="hidden text-right text-slate-600 lg:table-cell">{formatPara(p.makineFiyat, p.paraBirimi)}</td>
                  </>}
                  {yonet && <td className="text-right"><Link href={`${base}?duzenle=${p.id}`} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Düzenle"><Pencil className="inline size-3.5" /></Link></td>}
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
        {adet > SAYFA && (
          <div className="flex items-center justify-between border-t border-slate-100 p-3 text-sm">
            <span className="text-slate-500">{(sayfa - 1) * SAYFA + 1}–{Math.min(sayfa * SAYFA, adet)} / {adet}</span>
            <div className="flex gap-2">
              {sayfa > 1 && <ButonLink href={link(sayfa - 1)} kucuk>Önceki</ButonLink>}
              {sayfa * SAYFA < adet && <ButonLink href={link(sayfa + 1)} kucuk>Sonraki</ButonLink>}
            </div>
          </div>
        )}
      </Kart>
    </>
  );
}

function PozFormu({ kutuphaneId, poz }: { kutuphaneId: string; poz?: Poz }) {
  const v = (x: unknown) => (x === null || x === undefined || String(x) === "0" ? "" : String(x));
  return (
    <EylemFormu eylem={pozKaydet} sifirla={!poz} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="kutuphaneId" value={kutuphaneId} />
      {poz && <input type="hidden" name="id" value={poz.id} />}
      <Alan etiket="Poz No" zorunlu><Girdi name="pozNo" defaultValue={poz?.pozNo} required /></Alan>
      <Alan etiket="Tanım" zorunlu className="sm:col-span-2 lg:col-span-3"><Girdi name="tanim" defaultValue={poz?.tanim} required /></Alan>
      <Alan etiket="Birim" zorunlu>
        <Secim name="birim" defaultValue={poz?.birim ?? ""} required><option value="">—</option>{BIRIMLER.map((b) => <option key={b} value={b}>{BIRIM_ETIKET[b]}</option>)}</Secim>
      </Alan>
      <Alan etiket="Birim fiyat" ipucu="Bileşen girilirse otomatik"><SayiGirdi name="birimFiyat" defaultValue={v(poz?.birimFiyat)} /></Alan>
      <Alan etiket="Para birimi"><Secim name="paraBirimi" defaultValue={poz?.paraBirimi ?? "TRY"}><option>TRY</option><option>USD</option><option>EUR</option></Secim></Alan>
      <div />
      <Alan etiket="Malzeme"><SayiGirdi name="malzemeFiyat" defaultValue={v(poz?.malzemeFiyat)} /></Alan>
      <Alan etiket="İşçilik"><SayiGirdi name="iscilikFiyat" defaultValue={v(poz?.iscilikFiyat)} /></Alan>
      <Alan etiket="Taşeron"><SayiGirdi name="taseronFiyat" defaultValue={v(poz?.taseronFiyat)} /></Alan>
      <Alan etiket="Makine-Ekipman"><SayiGirdi name="makineFiyat" defaultValue={v(poz?.makineFiyat)} /></Alan>
      {poz && <Onay name="aktif" etiket="Aktif" defaultChecked={poz.aktif} />}
      <div className="sm:col-span-2 lg:col-span-4"><GonderButonu>{poz ? "Kaydet" : "Ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}
