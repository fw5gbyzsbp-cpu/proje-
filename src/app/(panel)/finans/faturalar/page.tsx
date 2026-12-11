import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { faturaOdemeleri } from "@/modules/finans/service";
import { faturaEkle, faturaSil } from "@/modules/finans/actions";
import { efaturaYukle } from "@/modules/efatura/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { BIRIM_ETIKET, BIRIMLER } from "@/lib/birim";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { FinansSekmeleri } from "../ortak";

export const metadata = { title: "Faturalar" };

const BILESEN = [["", "— maliyete yazma —"], ["MALZEME", "Malzeme"], ["ISCILIK", "İşçilik"], ["TASERON", "Taşeron"], ["MAKINE", "Makine"], ["GENEL_GIDER", "Genel gider"]] as const;

export default async function Faturalar({ searchParams }: { searchParams: Promise<{ yon?: string; durum?: string }> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const yonet = yetkiVar(u, "finans:yonet");
  const q = await searchParams;
  const [faturalar, cariler, projeler, hakedisler, ayar] = await Promise.all([
    prisma.fatura.findMany({ where: q.yon === "ALIS" || q.yon === "SATIS" ? { yon: q.yon } : {}, include: { cari: { select: { unvan: true } } }, orderBy: [{ tarih: "desc" }, { createdAt: "desc" }], take: 300 }),
    prisma.cari.findMany({ where: { deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
    prisma.hakedis.findMany({ where: { durum: { in: ["ONAYLANDI", "ODENDI"] } }, include: { sozlesme: { select: { no: true, cari: { select: { unvan: true } } } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
  ]);
  const odenen = await faturaOdemeleri(faturalar.map((f) => f.id));
  const bugun = new Date();
  const satirlar = faturalar.map((f) => {
    const net = d(f.toplamTutar).sub(f.tevkifatTutari);
    const kalan = net.sub(odenen.get(f.id) ?? 0);
    const gecikti = kalan.gt(0) && f.vadeTarihi && f.vadeTarihi < bugun;
    return { f, net, kalan, gecikti };
  }).filter((x) => q.durum === "acik" ? x.kalan.gt(0) : true);
  const kdv = String(ayar?.varsayilanKdv ?? 20);
  const satir = (i: number) => (
    <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-12">
      <Girdi name="k_tanim" placeholder={`Kalem ${i + 1}`} className="col-span-2 sm:col-span-4" />
      <Secim name="k_birim" defaultValue="ADET" className="sm:col-span-1">{BIRIMLER.map((b) => <option key={b} value={b}>{BIRIM_ETIKET[b]}</option>)}</Secim>
      <SayiGirdi name="k_miktar" placeholder="Miktar" className="sm:col-span-1" />
      <SayiGirdi name="k_birimFiyat" placeholder="Birim fiyat" className="sm:col-span-2" />
      <SayiGirdi name="k_kdv" defaultValue={kdv} title="KDV %" className="sm:col-span-1" />
      <Secim name="k_tevkifat" defaultValue="" title="Tevkifat" className="sm:col-span-1"><option value="">Tevk. yok</option>{["2/10", "3/10", "4/10", "5/10", "7/10", "9/10"].map((t) => <option key={t}>{t}</option>)}</Secim>
      <Secim name="k_bilesen" defaultValue="" title="Maliyet bileşeni" className="col-span-2 sm:col-span-2">{BILESEN.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim>
    </div>
  );

  return (
    <>
      <SayfaBasligi baslik="Faturalar" aciklama="Alış ve satış faturaları, vade ve ödeme durumu. Projeye bağlı alış faturası, seçilen bileşenle proje maliyetine yazılır." />
      <FinansSekmeleri aktif="/finans/faturalar" />
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}>+ Fatura gir</span>}>
            <EylemFormu eylem={faturaEkle} sifirla className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Alan etiket="Tür"><Secim name="yon"><option value="ALIS">Alış faturası</option><option value="SATIS">Satış faturası</option></Secim></Alan>
                <Alan etiket="Fatura no" zorunlu><Girdi name="faturaNo" required /></Alan>
                <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugun.toISOString().slice(0, 10)} /></Alan>
                <Alan etiket="Vade"><Girdi type="date" name="vadeTarihi" /></Alan>
                <Alan etiket="Cari" zorunlu className="lg:col-span-2"><Secim name="cariId" required><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}</Secim></Alan>
                <Alan etiket="Proje"><Secim name="projeId"><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
                <Alan etiket="Hakediş faturası ise" ipucu="Maliyet hakedişten gelir"><Secim name="hakedisId"><option value="">—</option>{hakedisler.map((h) => <option key={h.id} value={h.id}>{h.sozlesme.no}/{h.no} · {h.sozlesme.cari.unvan}</option>)}</Secim></Alan>
                <Alan etiket="e-Fatura ETTN" className="lg:col-span-2"><Girdi name="ettn" /></Alan>
              </div>
              <div className="space-y-2">{[0, 1, 2, 3].map(satir)}</div>
              <GonderButonu>Faturayı kaydet</GonderButonu>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("ikincil")}>e-Fatura XML yükle</span>}>
            <p className="mt-3 text-sm text-slate-600">GİB e-Fatura / e-Arşiv portalından veya entegratörünüzden indirdiğiniz fatura <b>.xml</b> dosyalarını seçin (birden fazla seçilebilir). Cari, vergi numarasıyla eşleştirilir; yoksa açılır. Aynı fatura ikinci kez aktarılmaz.</p>
            <EylemFormu eylem={efaturaYukle} sifirla className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
              <Alan etiket="XML dosyaları" zorunlu className="sm:col-span-2"><input type="file" name="dosya" accept=".xml,text/xml,application/xml" multiple required className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm hover:file:bg-slate-200" /></Alan>
              <Alan etiket="Proje (alış faturaları için)"><Secim name="projeId"><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
              <Alan etiket="Maliyet bileşeni"><Secim name="bilesen" defaultValue="MALZEME">{BILESEN.map(([k, ad]) => <option key={k} value={k}>{ad}</option>)}</Secim></Alan>
              <div className="sm:col-span-2 lg:col-span-4"><GonderButonu>Faturaları aktar</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {[["", "Tümü"], ["ALIS", "Alış"], ["SATIS", "Satış"]].map(([k, ad]) => <Link key={k} href={`?yon=${k}${q.durum ? `&durum=${q.durum}` : ""}`} className={clsx("rounded-full px-3 py-1 ring-1 ring-slate-200", (q.yon ?? "") === k ? "bg-grafit-900 text-marka-300" : "bg-white")}>{ad}</Link>)}
        <Link href={`?yon=${q.yon ?? ""}${q.durum === "acik" ? "" : "&durum=acik"}`} className={clsx("rounded-full px-3 py-1 ring-1 ring-slate-200", q.durum === "acik" ? "bg-grafit-900 text-marka-300" : "bg-white")}>Yalnız açık</Link>
      </div>
      <Kart govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Tarih</th><th>No</th><th>Cari</th><th className="text-right">Matrah</th><th className="text-right">KDV</th><th className="text-right">Net (tevk. sonrası)</th><th className="text-right">Kalan</th><th>Vade</th><th /></tr></thead>
          <tbody className="rakam">
            {satirlar.map(({ f, net, kalan, gecikti }) => (
              <tr key={f.id}>
                <td className="whitespace-nowrap">{tarihTR(f.tarih)}</td>
                <td><Rozet renk={f.yon === "SATIS" ? "yesil" : "mavi"}>{f.yon === "SATIS" ? "Satış" : "Alış"}</Rozet> <span className="font-mono text-sm">{f.faturaNo}</span>{f.hakedisId && <Rozet>hakediş</Rozet>}</td>
                <td>{f.cari.unvan}</td>
                <td className="text-right">{formatPara(f.tutar)}</td>
                <td className="text-right">{formatPara(f.kdvTutari)}{d(f.tevkifatTutari).gt(0) && <div className="text-xs text-slate-500">tevk. −{formatPara(f.tevkifatTutari)}</div>}</td>
                <td className="text-right font-medium">{formatPara(net)}</td>
                <td className={clsx("text-right", kalan.gt(0) ? (gecikti ? "font-semibold text-red-600" : "text-amber-700") : "text-emerald-700")}>{kalan.gt(0) ? formatPara(kalan) : "Kapandı"}</td>
                <td className="whitespace-nowrap">{tarihTR(f.vadeTarihi)}{gecikti && <Rozet renk="kirmizi">gecikti</Rozet>}</td>
                <td className="whitespace-nowrap text-right">
                  {yonet && kalan.gt(0) && <Link className={butonSinifi("hayalet", true)} href={`/finans/hareketler?tip=${f.yon === "ALIS" ? "ODEME" : "TAHSILAT"}&cariId=${f.cariId}&faturaId=${f.id}&tutar=${kalan.toFixed(2)}`}>{f.yon === "ALIS" ? "Öde" : "Tahsil et"}</Link>}
                  {yonet && <SilButonu eylem={faturaSil} id={f.id} onay={`${f.faturaNo} silinsin mi?`} />}
                </td>
              </tr>
            ))}
            {satirlar.length === 0 && <tr><td colSpan={9} className="text-sm text-slate-500">Fatura yok.</td></tr>}
          </tbody>
        </Tablo>
      </Kart>
    </>
  );
}
