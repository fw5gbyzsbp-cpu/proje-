import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { Lock, Save } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { ekipmanPuantajKaydet } from "@/modules/ekipman/actions";
import { kilitliMi, sahaAyarlari } from "@/modules/saha/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { BosDurum, ButonLink, Istatistik, Kart, Rozet, SayfaBasligi, Uyari, clsx } from "@/components/ui";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { BIRIM_ETIKET } from "@/lib/birim";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "Ekipman Puantajı" };
const SAHIPLIK = { OZMAL: "Öz mal", KIRALIK: "Kiralık", TASERON: "Taşeron", LEASING: "Leasing" } as const;

export default async function EkipmanPuantaji({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const ayar = await sahaAyarlari();
  const [ekipmanlar, kayitlar] = await Promise.all([
    prisma.ekipman.findMany({ where: { aktif: true, deletedAt: null }, include: { cari: { select: { unvan: true } } }, orderBy: [{ tur: "asc" }, { ad: "asc" }] }),
    prisma.ekipmanPuantaji.findMany({ where: { projeId, tarih, deletedAt: null } }),
  ]);
  const kmap = new Map(kayitlar.map((k) => [k.ekipmanId, k]));
  const kilitli = kilitliMi(tarih, ayar.sahaKilitGun) && !projeYetkisiVar(u, projeId, "saha:kilitli-duzenle");
  const sayi = (v: unknown) => (v === null || v === undefined || Number(v) === 0 ? "" : String(Number(v)));
  const yol = `/projeler/${projeId}/ekipman`;
  const girdi = "rakam min-h-11 w-full rounded-lg px-2 text-right text-sm ring-1 ring-slate-300";

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Ekipman Günlük Puantajı"
        aciklama="İş makinesi, vinç ve kamyonların çalışma saati / seferi. Öz mal, kiralık ve taşeron ekipmanı."
        eylem={<><RaporLinki projeId={projeId} tur="ekipman" tarih={tarihStr} /><ButonLink href="/ekipmanlar">Ekipman kartları</ButonLink></>}
      />
      <div className="mb-4"><TarihGezgini yol={yol} tarih={tarihStr} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Çalışan ekipman" deger={kayitlar.filter((k) => Number(k.calismaSaati) > 0 || Number(k.seferSayisi ?? 0) > 0).length} />
        <Istatistik etiket="Toplam çalışma" deger={`${formatMiktar(kayitlar.reduce((t, k) => t.add(k.calismaSaati), d(0)))} saat`} />
        <Istatistik etiket="Arıza / bekleme" deger={`${formatMiktar(kayitlar.reduce((t, k) => t.add(k.arizaSaati).add(k.beklemeSaati), d(0)))} saat`} />
        {fiyat && <Istatistik etiket="Günün ekipman maliyeti" deger={formatPara(kayitlar.reduce((t, k) => t.add(k.tutar), d(0)))} />}
      </div>
      {kilitli && <div className="mb-4"><Uyari tur="uyari"><Lock className="mr-1 inline size-4" />{ayar.sahaKilitGun} günden eski kayıtlar kilitli.</Uyari></div>}
      {ekipmanlar.length === 0 ? (
        <Kart><BosDurum baslik="Ekipman kartı yok" aciklama="Önce ekipmanları tanımlayın (kepçe, vinç, kamyon…)."><ButonLink href="/ekipmanlar" tur="birincil">Ekipman ekle</ButonLink></BosDurum></Kart>
      ) : (
        <Kart govdeSinifi="p-0 sm:p-0">
          <EylemFormu eylem={ekipmanPuantajKaydet} cevrimdisi={{ eylem: "ekipmanPuantajKaydet", etiket: `Ekipman puantajı ${tarihStr}` }}>
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
            <div className="divide-y divide-slate-100">
              <div className="hidden grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5.5rem_5.5rem_5.5rem_minmax(0,10rem)_8rem] gap-2 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 lg:grid">
                <span>Ekipman</span><span className="text-right">Çalışma sa.</span><span className="text-right">Sefer</span><span className="text-right">Bekleme sa.</span><span className="text-right">Arıza sa.</span><span className="text-right">Yakıt lt</span><span>Not</span><span className="text-right">{fiyat ? "Tutar" : ""}</span>
              </div>
              {ekipmanlar.map((e) => {
                const k = kmap.get(e.id);
                return (
                  <div key={e.id} className={clsx("grid grid-cols-3 gap-2 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5.5rem_5.5rem_5.5rem_minmax(0,10rem)_8rem] lg:items-center", !k && "bg-amber-50/30")}>
                    <input type="hidden" name="eid" value={e.id} />
                    <div className="col-span-3 min-w-0 lg:col-span-1">
                      <div className="truncate font-medium">{e.ad} <span className="font-mono text-xs text-slate-400">{e.plakaSeriNo}</span></div>
                      <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500">{e.tur} · <Rozet>{SAHIPLIK[e.sahiplik]}</Rozet>{e.cari && ` ${e.cari.unvan}`}{fiyat && e.birimFiyat && ` · ${formatPara(e.birimFiyat)}/${BIRIM_ETIKET[e.birim]}`}</div>
                    </div>
                    <label className="text-xs text-slate-500 lg:contents"><span className="lg:hidden">Çalışma sa.</span><input name={`calisma_${e.id}`} inputMode="decimal" defaultValue={sayi(k?.calismaSaati)} disabled={kilitli} className={girdi} /></label>
                    <label className="text-xs text-slate-500 lg:contents"><span className="lg:hidden">Sefer</span><input name={`sefer_${e.id}`} inputMode="decimal" defaultValue={sayi(k?.seferSayisi)} disabled={kilitli} className={girdi} /></label>
                    <label className="text-xs text-slate-500 lg:contents"><span className="lg:hidden">Bekleme sa.</span><input name={`bekleme_${e.id}`} inputMode="decimal" defaultValue={sayi(k?.beklemeSaati)} disabled={kilitli} className={girdi} /></label>
                    <label className="text-xs text-slate-500 lg:contents"><span className="lg:hidden">Arıza sa.</span><input name={`ariza_${e.id}`} inputMode="decimal" defaultValue={sayi(k?.arizaSaati)} disabled={kilitli} className={girdi} /></label>
                    <label className="text-xs text-slate-500 lg:contents"><span className="lg:hidden">Yakıt lt</span><input name={`yakit_${e.id}`} inputMode="decimal" defaultValue={sayi(k?.yakitLt)} disabled={kilitli} className={girdi} /></label>
                    <input name={`not_${e.id}`} defaultValue={k?.aciklama ?? ""} placeholder="Not (ör. temel kazısı)" disabled={kilitli} className="col-span-3 min-h-11 rounded-lg px-2 text-sm ring-1 ring-slate-300 lg:col-span-1" />
                    <div className="rakam col-span-3 text-right text-sm lg:col-span-1">{fiyat && k ? formatPara(k.tutar) : ""}</div>
                  </div>
                );
              })}
            </div>
            {!kilitli && (
              <div className="sticky bottom-0 flex justify-end border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
                <GonderButonu><Save className="size-4" /> Kaydet</GonderButonu>
              </div>
            )}
          </EylemFormu>
        </Kart>
      )}
    </>
  );
}
