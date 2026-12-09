import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { hesapBakiyeleri, HAREKET_TIPI } from "@/modules/finans/service";
import { hesapDurum, hesapEkle } from "@/modules/finans/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { FinansSekmeleri, Tutar } from "../ortak";

export const metadata = { title: "Banka & Kasa" };

export default async function Hesaplar({ searchParams }: { searchParams: Promise<{ hesap?: string }> }) {
  const u = await sayfaYetkisi("finans:goruntule");
  const yonet = yetkiVar(u, "finans:yonet");
  const secili = (await searchParams).hesap;
  const [{ bankalar, kasalar }, projeler] = await Promise.all([hesapBakiyeleri(), prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } })]);
  const tum = [...bankalar.map((b) => ({ ...b, tur: "BANKA" as const, alt: `${b.banka}${b.iban ? ` · ${b.iban}` : ""}` })), ...kasalar.map((k) => ({ ...k, tur: "KASA" as const, alt: k.proje?.ad ?? "Merkez" }))];
  const sec = tum.find((h) => h.id === secili) ?? null;

  let ekstre: { id: string; tarih: Date; tip: keyof typeof HAREKET_TIPI; aciklama: string; giris: ReturnType<typeof d>; cikis: ReturnType<typeof d>; bakiye: ReturnType<typeof d> }[] = [];
  if (sec) {
    const alan = sec.tur === "BANKA" ? { bankaHesabiId: sec.id } : { kasaId: sec.id };
    const hedef = sec.tur === "BANKA" ? { hedefBankaHesabiId: sec.id } : { hedefKasaId: sec.id };
    const hs = await prisma.finansHareketi.findMany({ where: { OR: [alan, hedef] }, include: { cari: { select: { unvan: true } } }, orderBy: [{ tarih: "asc" }, { createdAt: "asc" }] });
    let b = d(sec.acilisBakiyesi);
    ekstre = hs.map((h) => {
      const hedefMi = h.tip === "VIRMAN" && (h.hedefBankaHesabiId === sec.id || h.hedefKasaId === sec.id);
      const giris = hedefMi || HAREKET_TIPI[h.tip].yon > 0 ? d(h.tutar) : d(0);
      const cikis = giris.isZero() ? d(h.tutar) : d(0);
      b = b.add(giris).sub(cikis);
      return { id: h.id, tarih: h.tarih, tip: h.tip, aciklama: [h.cari?.unvan, h.belgeNo, h.aciklama].filter(Boolean).join(" · "), giris, cikis, bakiye: b };
    });
  }

  return (
    <>
      <SayfaBasligi baslik="Banka & Kasa" aciklama="Hesap seçerek ekstresini görün." />
      <FinansSekmeleri aktif="/finans/hesaplar" />
      {yonet && (
        <Kart className="mb-5">
          <Acilir ozet={<span className={butonSinifi(tum.length ? "ikincil" : "birincil")}>+ Banka hesabı / kasa ekle</span>} acik={tum.length === 0}>
            <EylemFormu eylem={hesapEkle} sifirla className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Alan etiket="Tür"><Secim name="tur"><option value="BANKA">Banka hesabı</option><option value="KASA">Kasa</option></Secim></Alan>
              <Alan etiket="Hesap adı" zorunlu><Girdi name="ad" placeholder="Ziraat TL ticari / Şantiye kasası" required /></Alan>
              <Alan etiket="Banka (banka hesabında)"><Girdi name="banka" /></Alan>
              <Alan etiket="Şube"><Girdi name="sube" /></Alan>
              <Alan etiket="IBAN" className="lg:col-span-2"><Girdi name="iban" placeholder="TR.." /></Alan>
              <Alan etiket="Para birimi"><Secim name="paraBirimi"><option>TRY</option><option>USD</option><option>EUR</option></Secim></Alan>
              <Alan etiket="Açılış bakiyesi"><SayiGirdi name="acilisBakiyesi" /></Alan>
              <Alan etiket="Kasa projesi (kasada)"><Secim name="projeId"><option value="">Merkez</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
              <Alan etiket="Muhasebe kodu"><Girdi name="muhasebeKodu" placeholder="102.01.001" /></Alan>
              <div className="flex items-end"><GonderButonu>Ekle</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <Kart className="mb-5" govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Hesap</th><th>Tür</th><th className="text-right">Bakiye</th><th /></tr></thead>
          <tbody className="rakam">
            {tum.map((h) => (
              <tr key={h.id} className={clsx(h.id === sec?.id && "bg-marka-50", !h.aktif && "text-slate-400")}>
                <td><a href={`?hesap=${h.id}`} className="font-medium text-marka-700 hover:underline">{h.ad}</a><div className="text-xs text-slate-500">{h.alt}</div></td>
                <td><Rozet renk={h.tur === "BANKA" ? "mavi" : "yesil"}>{h.tur === "BANKA" ? "Banka" : "Kasa"}</Rozet>{!h.aktif && <Rozet>Kapalı</Rozet>}</td>
                <td className="text-right font-medium"><Tutar v={h.bakiye} renkli /> <span className="text-xs text-slate-500">{h.paraBirimi !== "TRY" ? h.paraBirimi : ""}</span></td>
                <td className="text-right">{yonet && (
                  <EylemFormu eylem={hesapDurum} mesajGizle className="inline"><input type="hidden" name="id" value={h.id} /><input type="hidden" name="tur" value={h.tur} /><input type="hidden" name="aktif" value={h.aktif ? "0" : "1"} /><GonderButonu kucuk tur="hayalet">{h.aktif ? "Kapat" : "Aç"}</GonderButonu></EylemFormu>
                )}</td>
              </tr>
            ))}
            {tum.length === 0 && <tr><td colSpan={4} className="text-sm text-slate-500">Henüz banka hesabı veya kasa yok.</td></tr>}
          </tbody>
        </Tablo>
      </Kart>
      {sec && (
        <Kart baslik={`${sec.ad} ekstresi`} aciklama={`Açılış bakiyesi ${formatPara(sec.acilisBakiyesi)}`} govdeSinifi="p-0 sm:p-0">
          <Tablo>
            <thead><tr><th>Tarih</th><th>İşlem</th><th>Açıklama</th><th className="text-right">Giriş</th><th className="text-right">Çıkış</th><th className="text-right">Bakiye</th></tr></thead>
            <tbody className="rakam">
              {ekstre.map((x) => (
                <tr key={x.id}><td className="whitespace-nowrap">{tarihTR(x.tarih)}</td><td>{HAREKET_TIPI[x.tip].ad}</td><td className="text-slate-600">{x.aciklama}</td>
                  <td className="text-right text-emerald-700">{x.giris.isZero() ? "" : formatPara(x.giris)}</td><td className="text-right text-red-600">{x.cikis.isZero() ? "" : formatPara(x.cikis)}</td><td className="text-right font-medium">{formatPara(x.bakiye)}</td></tr>
              ))}
              {ekstre.length === 0 && <tr><td colSpan={6} className="text-sm text-slate-500">Hareket yok.</td></tr>}
            </tbody>
          </Tablo>
        </Kart>
      )}
    </>
  );
}
