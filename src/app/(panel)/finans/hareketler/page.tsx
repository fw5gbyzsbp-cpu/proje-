import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { HAREKET_TIPI } from "@/modules/finans/service";
import { hareketEkle, hareketSil } from "@/modules/finans/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Alan, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";
import { FinansSekmeleri, hesapSecenekleri } from "../ortak";

export const metadata = { title: "Ödeme / Tahsilat" };

export default async function Hareketler({ searchParams }: { searchParams: Promise<{ tip?: string; cariId?: string; faturaId?: string; hakedisId?: string; tutar?: string }> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const yonet = yetkiVar(u, "finans:yonet");
  const q = await searchParams;
  const [hesaplar, cariler, projeler, hareketler, faturalar] = await Promise.all([
    hesapSecenekleri(),
    prisma.cari.findMany({ where: { deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
    prisma.finansHareketi.findMany({
      where: q.cariId ? { cariId: q.cariId } : {},
      include: { cari: { select: { unvan: true } }, proje: { select: { ad: true } }, bankaHesabi: { select: { ad: true } }, kasa: { select: { ad: true } }, hedefBankaHesabi: { select: { ad: true } }, hedefKasa: { select: { ad: true } }, fatura: { select: { faturaNo: true } } },
      orderBy: [{ tarih: "desc" }, { createdAt: "desc" }], take: 200,
    }),
    prisma.fatura.findMany({ orderBy: { tarih: "desc" }, take: 300, select: { id: true, faturaNo: true, yon: true, cari: { select: { unvan: true } } } }),
  ]);
  const bugun = new Date().toISOString().slice(0, 10);
  const tip = q.tip && q.tip in HAREKET_TIPI ? q.tip : "ODEME";

  return (
    <>
      <SayfaBasligi baslik="Ödeme / Tahsilat" aciklama="Cariye ödeme, cariden tahsilat, hesaplar arası virman, banka masrafı." />
      <FinansSekmeleri aktif="/finans/hareketler" />
      {yonet && (hesaplar.length === 0 ? <div className="mb-5"><Uyari tur="uyari">Önce <a href="/finans/hesaplar" className="underline">Banka & kasa</a> sayfasından bir hesap ekleyin.</Uyari></div> : (
        <Kart className="mb-5" baslik="Yeni hareket">
          <EylemFormu eylem={hareketEkle} temizle={["tutar", "belgeNo", "aciklama"]} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Alan etiket="İşlem"><Secim name="tip" defaultValue={tip}>{Object.entries(HAREKET_TIPI).map(([k, v]) => <option key={k} value={k}>{v.ad}</option>)}</Secim></Alan>
            <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugun} /></Alan>
            <Alan etiket="Banka / kasa" zorunlu className="lg:col-span-2"><Secim name="hesap" required><option value="">—</option>{hesaplar.map((h) => <option key={h.deger} value={h.deger}>{h.ad}</option>)}</Secim></Alan>
            <Alan etiket="Tutar (₺)" zorunlu><SayiGirdi name="tutar" required defaultValue={q.tutar} /></Alan>
            <Alan etiket="Belge / dekont no"><Girdi name="belgeNo" /></Alan>
            <Alan etiket="Cari (ödeme/tahsilatta)" className="lg:col-span-2"><Secim name="cariId" defaultValue={q.cariId ?? ""}><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}</Secim></Alan>
            <Alan etiket="Proje"><Secim name="projeId"><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
            <Alan etiket="Fatura (isteğe bağlı)"><Secim name="faturaId" defaultValue={q.faturaId ?? ""}><option value="">—</option>{faturalar.map((f) => <option key={f.id} value={f.id}>{f.yon === "ALIS" ? "Alış" : "Satış"} {f.faturaNo} · {f.cari.unvan}</option>)}</Secim></Alan>
            <Alan etiket="Virmanda hedef hesap"><Secim name="hedefHesap"><option value="">—</option>{hesaplar.map((h) => <option key={h.deger} value={h.deger}>{h.ad}</option>)}</Secim></Alan>
            {q.hakedisId && <input type="hidden" name="hakedisId" value={q.hakedisId} />}
            <Alan etiket="Açıklama" className="lg:col-span-5"><Girdi name="aciklama" /></Alan>
            <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
          </EylemFormu>
        </Kart>
      ))}
      <Kart baslik="Son hareketler" aciklama="En yeni 200 kayıt" govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Tarih</th><th>İşlem</th><th>Hesap</th><th>Cari / açıklama</th><th>Proje</th><th className="text-right">Tutar</th><th /></tr></thead>
          <tbody className="rakam">
            {hareketler.map((h) => {
              const yon = HAREKET_TIPI[h.tip].yon;
              return (
                <tr key={h.id}>
                  <td className="whitespace-nowrap">{tarihTR(h.tarih)}</td>
                  <td><Rozet renk={yon > 0 ? "yesil" : yon < 0 ? "kirmizi" : "gri"}>{HAREKET_TIPI[h.tip].ad}</Rozet>{h.cekSenetId && <Rozet>çek</Rozet>}</td>
                  <td className="text-sm">{h.bankaHesabi?.ad ?? h.kasa?.ad}{h.tip === "VIRMAN" && ` → ${h.hedefBankaHesabi?.ad ?? h.hedefKasa?.ad}`}</td>
                  <td>{h.cari?.unvan}<div className="text-xs text-slate-500">{[h.fatura && `Fatura ${h.fatura.faturaNo}`, h.belgeNo, h.aciklama].filter(Boolean).join(" · ")}</div></td>
                  <td className="text-sm">{h.proje?.ad ?? ""}</td>
                  <td className={`text-right font-medium ${yon > 0 ? "text-emerald-700" : yon < 0 ? "text-red-600" : ""}`}>{formatPara(h.tutar)}</td>
                  <td>{yonet && !h.cekSenetId && <SilButonu eylem={hareketSil} id={h.id} onay="Hareket silinsin mi?" />}</td>
                </tr>
              );
            })}
            {hareketler.length === 0 && <tr><td colSpan={7} className="text-sm text-slate-500">Hareket yok.</td></tr>}
          </tbody>
        </Tablo>
      </Kart>
    </>
  );
}
