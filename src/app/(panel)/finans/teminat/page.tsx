import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { TEMINAT_DURUM, TEMINAT_TURU } from "@/modules/finans/service";
import { teminatDurum, teminatEkle } from "@/modules/finans/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { FinansSekmeleri } from "../ortak";

export const metadata = { title: "Teminat Mektupları" };

export default async function Teminat({ searchParams }: { searchParams: Promise<{ tum?: string }> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const yonet = yetkiVar(u, "finans:yonet");
  const tum = (await searchParams).tum === "1";
  const [liste, cariler, projeler, sozlesmeler, bankalar] = await Promise.all([
    prisma.teminatMektubu.findMany({ where: tum ? {} : { durum: "AKTIF" }, include: { cari: { select: { unvan: true } }, proje: { select: { ad: true } }, sozlesme: { select: { no: true } } }, orderBy: [{ durum: "asc" }, { vadeTarihi: "asc" }] }),
    prisma.cari.findMany({ where: { deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
    prisma.sozlesme.findMany({ where: { deletedAt: null, durum: { not: "IPTAL" } }, select: { id: true, no: true, cari: { select: { unvan: true } } }, orderBy: { no: "desc" } }),
    prisma.bankaHesabi.findMany({ where: { aktif: true }, orderBy: { ad: "asc" } }),
  ]);
  const aktif = liste.filter((t) => t.durum === "AKTIF");
  const verilen = aktif.filter((t) => t.yon === "VERILEN");
  const alinan = aktif.filter((t) => t.yon === "ALINAN");
  // Yıllık komisyon tahmini: tutar × oran (yalnız bizim verdiğimiz mektuplar)
  const komisyon = verilen.reduce((t, x) => t.add(x.komisyonOrani ? d(x.tutar).mul(x.komisyonOrani).div(100) : 0), d(0));
  const bugun = new Date();
  const gun = (t: Date | null) => (t ? Math.ceil((t.getTime() - bugun.getTime()) / 86_400_000) : null);

  return (
    <>
      <SayfaBasligi baslik="Teminat Mektupları" aciklama="Bizim verdiğimiz (işverene) ve bize verilen (taşeron/tedarikçiden) mektuplar; süre takibi ve iade." />
      <FinansSekmeleri aktif="/finans/teminat" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Verdiğimiz (aktif)" deger={formatPara(verilen.reduce((t, x) => t.add(x.tutar), d(0)))} alt={`${verilen.length} mektup · banka limitinden düşer`} />
        <Istatistik etiket="Yıllık komisyon tahmini" deger={formatPara(komisyon)} />
        <Istatistik etiket="Aldığımız (aktif)" deger={formatPara(alinan.reduce((t, x) => t.add(x.tutar), d(0)))} alt={`${alinan.length} mektup`} />
        <Istatistik etiket="60 gün içinde biten" deger={String(aktif.filter((t) => { const g = gun(t.vadeTarihi); return g !== null && g <= 60; }).length)} renk="kirmizi" />
      </div>
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi("birincil")}>+ Teminat mektubu</span>}>
            <EylemFormu eylem={teminatEkle} sifirla className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Alan etiket="Yön"><Secim name="yon"><option value="VERILEN">Verdiğimiz (işverene)</option><option value="ALINAN">Aldığımız (taşerondan)</option></Secim></Alan>
              <Alan etiket="Tür"><Secim name="tur" defaultValue="KESIN">{Object.entries(TEMINAT_TURU).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
              <Alan etiket="Mektup no" zorunlu><Girdi name="mektupNo" required /></Alan>
              <Alan etiket="Tutar (₺)" zorunlu><SayiGirdi name="tutar" required /></Alan>
              <Alan etiket="Banka" zorunlu><Girdi name="banka" required list="banka-listesi" /><datalist id="banka-listesi">{bankalar.map((b) => <option key={b.id} value={b.banka} />)}</datalist></Alan>
              <Alan etiket="Bizim hesap (verdiğimizde)"><Secim name="bankaHesabiId"><option value="">—</option>{bankalar.map((b) => <option key={b.id} value={b.id}>{b.ad}</option>)}</Secim></Alan>
              <Alan etiket="Muhatap / veren cari" zorunlu className="lg:col-span-2"><Secim name="cariId" required><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}</Secim></Alan>
              <Alan etiket="Sözleşme"><Secim name="sozlesmeId"><option value="">—</option>{sozlesmeler.map((s) => <option key={s.id} value={s.id}>{s.no} · {s.cari.unvan}</option>)}</Secim></Alan>
              <Alan etiket="Proje"><Secim name="projeId"><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
              <Alan etiket="Düzenleme"><Girdi type="date" name="duzenlemeTarihi" defaultValue={bugun.toISOString().slice(0, 10)} /></Alan>
              <Alan etiket="Vade" ipucu="Boş = süresiz"><Girdi type="date" name="vadeTarihi" /></Alan>
              <Alan etiket="Yıllık komisyon (%)"><SayiGirdi name="komisyonOrani" /></Alan>
              <Alan etiket="Açıklama" className="lg:col-span-3"><Girdi name="aciklama" /></Alan>
              <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <div className="mb-3 text-sm"><a href={tum ? "?" : "?tum=1"} className="text-marka-700 underline">{tum ? "Yalnız aktifleri göster" : "İade edilenler dahil tümü"}</a></div>
      <Kart govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Mektup</th><th>Muhatap</th><th>Sözleşme / proje</th><th className="text-right">Tutar</th><th>Vade</th><th>Durum</th><th>İşlem</th></tr></thead>
          <tbody className="rakam">
            {liste.map((t) => {
              const g = gun(t.vadeTarihi);
              return (
                <tr key={t.id}>
                  <td><Rozet renk={t.yon === "VERILEN" ? "turuncu" : "mavi"}>{t.yon === "VERILEN" ? "Verilen" : "Alınan"}</Rozet> {TEMINAT_TURU[t.tur]}<div className="font-mono text-xs text-slate-500">{t.banka} · {t.mektupNo}</div></td>
                  <td>{t.cari.unvan}</td>
                  <td className="text-sm">{t.sozlesme?.no}{t.proje && <div className="text-xs text-slate-500">{t.proje.ad}</div>}</td>
                  <td className="text-right font-medium">{formatPara(t.tutar)}{t.komisyonOrani && <div className="text-xs text-slate-500">%{formatMiktar(t.komisyonOrani)} kom.</div>}</td>
                  <td className={clsx("whitespace-nowrap", t.durum === "AKTIF" && g !== null && g <= 30 && "font-semibold text-red-600")}>{t.vadeTarihi ? tarihTR(t.vadeTarihi) : "Süresiz"}{t.durum === "AKTIF" && g !== null && <div className="text-xs">{g < 0 ? `${-g} gün geçti` : `${g} gün kaldı`}</div>}</td>
                  <td><Rozet renk={TEMINAT_DURUM[t.durum].renk}>{TEMINAT_DURUM[t.durum].ad}</Rozet>{t.iadeTarihi && <div className="text-xs text-slate-500">{tarihTR(t.iadeTarihi)}</div>}</td>
                  <td>{yonet && t.durum === "AKTIF" && (
                    <div className="flex flex-wrap gap-1">
                      <EylemFormu eylem={teminatDurum} className="inline-flex gap-1"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="islem" value="UZAT" /><Girdi type="date" name="vadeTarihi" required className="w-36" /><GonderButonu kucuk tur="hayalet">Uzat</GonderButonu></EylemFormu>
                      <EylemFormu eylem={teminatDurum} onay="Mektup iade edildi olarak işaretlensin mi?"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="islem" value="IADE" /><GonderButonu kucuk tur="ikincil">İade</GonderButonu></EylemFormu>
                      <EylemFormu eylem={teminatDurum} onay="Mektup nakde çevrildi (tazmin) olarak işaretlensin mi?"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="islem" value="NAKDE" /><GonderButonu kucuk tur="tehlike">Nakde çevrildi</GonderButonu></EylemFormu>
                    </div>
                  )}</td>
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
