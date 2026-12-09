import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { CEK_DURUM } from "@/modules/finans/service";
import { cekDurum, cekEkle } from "@/modules/finans/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { FinansSekmeleri, hesapSecenekleri } from "../ortak";

export const metadata = { title: "Çek & Senet" };

export default async function CekSenet({ searchParams }: { searchParams: Promise<{ tum?: string }> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const yonet = yetkiVar(u, "finans:yonet");
  const tum = (await searchParams).tum === "1";
  const [liste, cariler, projeler, hesaplar] = await Promise.all([
    prisma.cekSenet.findMany({ where: tum ? {} : { durum: { in: ["PORTFOYDE", "TAHSILE_VERILDI"] } }, include: { cari: { select: { unvan: true } }, proje: { select: { ad: true } } }, orderBy: { vade: "asc" } }),
    prisma.cari.findMany({ where: { deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
    hesapSecenekleri(),
  ]);
  const ciroAdlari = new Map(cariler.map((c) => [c.id, c.unvan]));
  const acik = liste.filter((c) => ["PORTFOYDE", "TAHSILE_VERILDI"].includes(c.durum));
  const alinan = acik.filter((c) => c.yon === "GELIR").reduce((t, c) => t.add(c.tutar), d(0));
  const verilen = acik.filter((c) => c.yon === "GIDER").reduce((t, c) => t.add(c.tutar), d(0));
  const bugun = new Date();
  const bugunStr = bugun.toISOString().slice(0, 10);
  const hesapSec = <Secim name="hesap" required className="w-auto"><option value="">Hesap…</option>{hesaplar.map((h) => <option key={h.deger} value={h.deger}>{h.ad}</option>)}</Secim>;

  return (
    <>
      <SayfaBasligi baslik="Çek & Senet" aciklama="Alınan (müşteri/işveren) ve verilen (tedarikçi/taşeron) çek ve senetler. Tahsil/ödeme anında banka hareketi oluşur." />
      <FinansSekmeleri aktif="/finans/cek-senet" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Portföydeki alınan" deger={formatPara(alinan)} renk="yesil" alt={`${acik.filter((c) => c.yon === "GELIR").length} adet`} />
        <Istatistik etiket="Ödenecek verilen" deger={formatPara(verilen)} renk="kirmizi" alt={`${acik.filter((c) => c.yon === "GIDER").length} adet`} />
      </div>
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}>+ Çek / senet</span>}>
            <EylemFormu eylem={cekEkle} sifirla className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Alan etiket="Yön"><Secim name="yon"><option value="GELIR">Alınan (bize verilen)</option><option value="GIDER">Verilen (bizim keşidemiz)</option></Secim></Alan>
              <Alan etiket="Tür"><Secim name="tur"><option value="CEK">Çek</option><option value="SENET">Senet</option></Secim></Alan>
              <Alan etiket="Seri / no" zorunlu><Girdi name="no" required /></Alan>
              <Alan etiket="Tutar (₺)" zorunlu><SayiGirdi name="tutar" required /></Alan>
              <Alan etiket="Cari" zorunlu className="lg:col-span-2"><Secim name="cariId" required><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}</Secim></Alan>
              <Alan etiket="Düzenleme"><Girdi type="date" name="duzenleme" defaultValue={bugunStr} /></Alan>
              <Alan etiket="Vade" zorunlu><Girdi type="date" name="vade" required /></Alan>
              <Alan etiket="Banka"><Girdi name="banka" /></Alan>
              <Alan etiket="Şube"><Girdi name="sube" /></Alan>
              <Alan etiket="Keşideci / borçlu"><Girdi name="borclu" /></Alan>
              <Alan etiket="Proje"><Secim name="projeId"><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
              <Alan etiket="Açıklama" className="lg:col-span-3"><Girdi name="aciklama" /></Alan>
              <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <div className="mb-3 text-sm"><a href={tum ? "?" : "?tum=1"} className="text-marka-700 underline">{tum ? "Yalnız açıkları göster" : "Kapananlar dahil tümünü göster"}</a></div>
      <Kart govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Vade</th><th>Yön</th><th>No</th><th>Cari</th><th className="text-right">Tutar</th><th>Durum</th><th>İşlem</th></tr></thead>
          <tbody className="rakam">
            {liste.map((c) => {
              const gecti = c.vade < bugun && ["PORTFOYDE", "TAHSILE_VERILDI"].includes(c.durum);
              const islem = (ad: string, etiket: string, ek?: React.ReactNode, tur: "ikincil" | "hayalet" | "tehlike" = "ikincil") => (
                <EylemFormu key={ad} eylem={cekDurum} className="inline-flex flex-wrap items-center gap-1" onay={ad === "KARSILIKSIZ" ? "Karşılıksız olarak işaretlensin mi?" : undefined}>
                  <input type="hidden" name="id" value={c.id} /><input type="hidden" name="islem" value={ad} />{ek}<GonderButonu kucuk tur={tur}>{etiket}</GonderButonu>
                </EylemFormu>
              );
              return (
                <tr key={c.id}>
                  <td className={clsx("whitespace-nowrap", gecti && "font-semibold text-red-600")}>{tarihTR(c.vade)}</td>
                  <td><Rozet renk={c.yon === "GELIR" ? "yesil" : "turuncu"}>{c.yon === "GELIR" ? "Alınan" : "Verilen"} {c.tur === "CEK" ? "çek" : "senet"}</Rozet></td>
                  <td className="font-mono text-sm">{c.no}<div className="font-sans text-xs text-slate-500">{[c.banka, c.borclu].filter(Boolean).join(" · ")}</div></td>
                  <td>{c.cari.unvan}{c.ciroCariId && <div className="text-xs text-slate-500">ciro → {ciroAdlari.get(c.ciroCariId)}</div>}{c.proje && <div className="text-xs text-slate-500">{c.proje.ad}</div>}</td>
                  <td className="text-right font-medium">{formatPara(c.tutar)}</td>
                  <td><Rozet renk={CEK_DURUM[c.durum].renk}>{CEK_DURUM[c.durum].ad}</Rozet></td>
                  <td className="space-y-1">
                    {yonet && c.yon === "GELIR" && ["PORTFOYDE", "TAHSILE_VERILDI"].includes(c.durum) && <div className="flex flex-wrap gap-1">
                      {islem("TAHSIL", "Tahsil edildi", <>{hesapSec}<input type="hidden" name="tarih" value={bugunStr} /></>)}
                      {c.durum === "PORTFOYDE" && islem("TAHSILE_VER", "Bankaya ver", undefined, "hayalet")}
                      {islem("KARSILIKSIZ", "Karşılıksız", undefined, "tehlike")}
                    </div>}
                    {yonet && c.yon === "GELIR" && c.durum === "PORTFOYDE" && islem("CIRO", "Ciro et", <Secim name="ciroCariId" required className="w-auto"><option value="">Kime…</option>{cariler.filter((x) => x.id !== c.cariId).map((x) => <option key={x.id} value={x.id}>{x.unvan}</option>)}</Secim>, "hayalet")}
                    {yonet && c.yon === "GIDER" && c.durum === "PORTFOYDE" && islem("ODE", "Ödendi", <>{hesapSec}<input type="hidden" name="tarih" value={bugunStr} /></>)}
                    {yonet && !["PORTFOYDE", "IPTAL"].includes(c.durum) && islem("GERI_AL", "Geri al", undefined, "hayalet")}
                  </td>
                </tr>
              );
            })}
            {liste.length === 0 && <tr><td colSpan={7} className="text-sm text-slate-500">Kayıt yok.</td></tr>}
          </tbody>
        </Tablo>
      </Kart>
    </>
  );
}
