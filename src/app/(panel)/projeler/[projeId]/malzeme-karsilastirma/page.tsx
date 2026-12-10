import Link from "next/link";
import { notFound } from "next/navigation";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { betonDemirKarsilastirma } from "@/modules/mutabakat/service";
import { BosDurum, Istatistik, Kart, SayfaBasligi, Tablo, Uyari } from "@/components/ui";
import { d, formatMiktar } from "@/lib/para";

export const metadata = { title: "Beton & Demir Karşılaştırma" };

/** Fark yüzdesi (gelen − imalat) / imalat: kayıp/fire göstergesi */
function Fire({ gelen, imalat }: { gelen: ReturnType<typeof d>; imalat: ReturnType<typeof d> }) {
  if (imalat.isZero()) return <span className="text-slate-400">—</span>;
  const oran = gelen.sub(imalat).div(imalat).mul(100);
  const renk = oran.gt(5) ? "text-red-700 font-semibold" : oran.gt(2) ? "text-amber-700" : oran.lt(-2) ? "text-sky-700" : "text-emerald-700";
  return <span className={renk} data-fire={oran.toFixed(1)}>%{oran.toFixed(1).replace(".", ",")}</span>;
}

export default async function MalzemeKarsilastirma({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId);
  if (!projeYetkisiVar(u, projeId, "kesif:goruntule") && !projeYetkisiVar(u, projeId, "saha:giris")) notFound();
  const r = await betonDemirKarsilastirma(projeId);
  const betonKesif = r.beton.reduce((t, b) => t.add(b.kesif), d(0));
  const betonImalat = r.beton.reduce((t, b) => t.add(b.imalat), d(0));
  const ton = (kg: ReturnType<typeof d>) => `${formatMiktar(kg.div(1000).toDecimalPlaces(3))} ton`;

  return (
    <>
      <SayfaBasligi
        ust={<Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link>}
        baslik="Beton & Demir Karşılaştırma"
        aciklama="Keşifteki miktar, şantiyeye gelen (irsaliye) ve imalatta kullanılan (ilerleme) karşılaştırılır. Gelen − imalat farkı fire/kayıptır; %2'ye kadar normal, %5 üstü incelenmeli."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <Istatistik etiket="Beton geldi" deger={`${formatMiktar(r.betonToplamGelen)} m³`} alt={betonKesif.gt(0) ? `keşfin %${r.betonToplamGelen.div(betonKesif).mul(100).toFixed(0)}'i` : "keşifte beton kalemi yok"} />
        <Istatistik etiket="Beton kalan (keşif)" deger={`${formatMiktar(betonKesif.sub(r.betonToplamGelen))} m³`} renk={betonKesif.gt(0) && r.betonToplamGelen.gt(betonKesif) ? "kirmizi" : undefined} />
        <Istatistik etiket="Demir geldi" deger={ton(r.demir.gelenKg)} alt={r.demir.kesifKg.gt(0) ? `keşfin %${r.demir.gelenKg.div(r.demir.kesifKg).mul(100).toFixed(0)}'i` : "keşifte donatı kalemi yok"} />
        <Istatistik etiket="Demir kalan (keşif)" deger={ton(r.demir.kesifKg.sub(r.demir.gelenKg))} renk={r.demir.kesifKg.gt(0) && r.demir.gelenKg.gt(r.demir.kesifKg) ? "kirmizi" : undefined} />
      </div>

      <Kart className="mb-5" baslik="Beton (m³)" aciklama="Beton girişinde seçilen keşif kalemine göre. İmalat sütunu, aynı kalem için girilen ilerleme (imalat) miktarıdır." govdeSinifi="p-0 sm:p-0">
        {r.beton.length || r.bagsizBeton.gt(0) ? (
          <Tablo>
            <thead><tr><th>Keşif kalemi</th><th className="text-right">Keşif</th><th className="text-right">Gelen</th><th className="text-right">Kalan</th><th className="text-right">İmalat</th><th className="text-right">Fire</th></tr></thead>
            <tbody className="rakam">
              {r.beton.map((b) => (
                <tr key={b.id} data-beton={b.tanim}>
                  <td><div className="font-medium">{b.tanim}</div>{b.pozNo && <div className="text-xs text-slate-500">{b.pozNo}</div>}</td>
                  <td className="text-right">{formatMiktar(b.kesif)}</td>
                  <td className="text-right" data-gelen={b.gelen.toString()}>{formatMiktar(b.gelen)}</td>
                  <td className={`text-right ${b.gelen.gt(b.kesif) ? "text-red-700" : ""}`}>{formatMiktar(b.kesif.sub(b.gelen))}</td>
                  <td className="text-right">{formatMiktar(b.imalat)}</td>
                  <td className="text-right"><Fire gelen={b.gelen} imalat={b.imalat} /></td>
                </tr>
              ))}
              {r.bagsizBeton.gt(0) && (
                <tr><td className="text-amber-800">Keşif kalemi seçilmeden girilen beton</td><td /><td className="text-right">{formatMiktar(r.bagsizBeton)}</td><td colSpan={3} className="text-xs text-slate-500">Beton girişinde kalem seçilirse karşılaştırmaya girer.</td></tr>
              )}
            </tbody>
            <tfoot><tr><td>Toplam</td><td className="text-right">{formatMiktar(betonKesif)}</td><td className="text-right">{formatMiktar(r.betonToplamGelen)}</td><td className="text-right">{formatMiktar(betonKesif.sub(r.betonToplamGelen))}</td><td className="text-right">{formatMiktar(betonImalat)}</td><td /></tr></tfoot>
          </Tablo>
        ) : <div className="p-4"><BosDurum baslik="Beton kaydı veya m³ birimli beton keşif kalemi yok" /></div>}
      </Kart>

      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Kart baslik="Demir — keşif ve imalat" aciklama="Keşifte demir, donatı veya betonarme çeliği geçen TON/KG birimli kalemler." govdeSinifi="p-0 sm:p-0">
          {r.demir.kalemler.length ? (
            <Tablo>
              <thead><tr><th>Keşif kalemi</th><th className="text-right">Keşif</th><th className="text-right">İmalat</th></tr></thead>
              <tbody className="rakam">
                {r.demir.kalemler.map((k) => <tr key={k.id}><td>{k.tanim}</td><td className="text-right">{ton(k.kesifKg)}</td><td className="text-right">{ton(k.imalatKg)}</td></tr>)}
              </tbody>
              <tfoot><tr><td>Toplam</td><td className="text-right">{ton(r.demir.kesifKg)}</td><td className="text-right">{ton(r.demir.imalatKg)}</td></tr></tfoot>
            </Tablo>
          ) : <div className="p-4"><Uyari tur="uyari">Keşifte donatı kalemi bulunamadı (TON/KG birimli, adında demir, donatı veya çelik geçen).</Uyari></div>}
          {r.demir.kalemler.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3 text-sm">
              <span>Gelen {ton(r.demir.gelenKg)} · imalat {ton(r.demir.imalatKg)} · fire</span><Fire gelen={r.demir.gelenKg} imalat={r.demir.imalatKg} />
            </div>
          )}
        </Kart>
        <Kart baslik="Demir — gelen (çap bazında)" govdeSinifi="p-0 sm:p-0">
          {r.demir.caplar.length ? (
            <Tablo>
              <thead><tr><th>Çap</th><th className="text-right">Gelen</th><th className="text-right">Pay</th></tr></thead>
              <tbody className="rakam">
                {r.demir.caplar.map((c) => <tr key={c.cap} data-cap={c.cap}><td>Ø{c.cap}</td><td className="text-right">{formatMiktar(c.miktar)} kg</td><td className="text-right">%{c.miktar.div(r.demir.gelenKg).mul(100).toFixed(1).replace(".", ",")}</td></tr>)}
              </tbody>
              <tfoot><tr><td>Toplam</td><td className="text-right">{formatMiktar(r.demir.gelenKg)} kg</td><td /></tr></tfoot>
            </Tablo>
          ) : <div className="p-4"><BosDurum baslik="Demir girişi yok" /></div>}
        </Kart>
      </div>
    </>
  );
}
