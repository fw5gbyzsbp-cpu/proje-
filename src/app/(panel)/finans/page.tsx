import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { hesapBakiyeleri, nakitAkisi, projeGelirGider } from "@/modules/finans/service";
import { Istatistik, Kart, SayfaBasligi, Tablo, Uyari, clsx } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { d, formatPara } from "@/lib/para";
import { FinansSekmeleri, Tutar } from "./ortak";

export const metadata = { title: "Finans" };

const AY = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const ayAd = (a: string) => `${AY[Number(a.slice(5, 7)) - 1]} ${a.slice(2, 4)}`;

export default async function FinansOzet() {
  await sayfaYetkisi("finans:goruntule");
  const bugun = new Date();
  const otuzGun = new Date(bugun.getTime() + 30 * 86_400_000);
  const [{ bankalar, kasalar }, na, proje, cekVade, teminatVade] = await Promise.all([
    hesapBakiyeleri(), nakitAkisi(), projeGelirGider(),
    prisma.cekSenet.findMany({ where: { durum: { in: ["PORTFOYDE", "TAHSILE_VERILDI"] }, vade: { lte: otuzGun } }, include: { cari: { select: { unvan: true } } }, orderBy: { vade: "asc" } }),
    prisma.teminatMektubu.findMany({ where: { durum: "AKTIF", vadeTarihi: { lte: new Date(bugun.getTime() + 60 * 86_400_000) } }, include: { cari: { select: { unvan: true } } }, orderBy: { vadeTarihi: "asc" } }),
  ]);
  const banka = bankalar.filter((b) => b.aktif && b.paraBirimi === "TRY").reduce((t, b) => t.add(b.bakiye), d(0));
  const kasa = kasalar.filter((k) => k.aktif && k.paraBirimi === "TRY").reduce((t, k) => t.add(k.bakiye), d(0));
  const beklenenGiris = na.aylar.filter((a) => a >= na.bugunAy).reduce((t, a) => t.add(na.beklenen.giris.get(a)!), d(0));
  const beklenenCikis = na.aylar.filter((a) => a >= na.bugunAy).reduce((t, a) => t.add(na.beklenen.cikis.get(a)!), d(0));
  let kum = na.mevcut;

  return (
    <>
      <SayfaBasligi baslik="Finans" aciklama="Banka-kasa bakiyeleri, beklenen tahsilat ve ödemeler. Tutarlar TL, KDV dahil." />
      <FinansSekmeleri aktif="/finans" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Banka bakiyesi" deger={formatPara(banka)} alt={`${bankalar.filter((b) => b.aktif).length} hesap`} />
        <Istatistik etiket="Kasa bakiyesi" deger={formatPara(kasa)} alt={`${kasalar.filter((k) => k.aktif).length} kasa`} />
        <Istatistik etiket="Beklenen tahsilat" deger={formatPara(beklenenGiris)} alt="Çek, fatura, hakediş" renk="yesil" />
        <Istatistik etiket="Beklenen ödeme" deger={formatPara(beklenenCikis)} alt="Çek, fatura, hakediş" renk="kirmizi" />
      </div>

      {(cekVade.length > 0 || teminatVade.length > 0) && (
        <div className="mb-5 grid gap-3 lg:grid-cols-2">
          {cekVade.length > 0 && (
            <Uyari tur="uyari">
              <b>30 gün içinde vadesi gelen {cekVade.length} çek/senet:</b>{" "}
              {cekVade.slice(0, 4).map((c) => `${c.cari.unvan} ${formatPara(c.tutar)} (${tarihTR(c.vade)}${c.yon === "GELIR" ? ", alınan" : ", verilen"})`).join(" · ")}
              {cekVade.length > 4 && " …"} <Link href="/finans/cek-senet" className="underline">Çek & senet</Link>
            </Uyari>
          )}
          {teminatVade.length > 0 && (
            <Uyari tur="uyari">
              <b>60 gün içinde süresi dolan {teminatVade.length} teminat mektubu:</b>{" "}
              {teminatVade.slice(0, 3).map((t) => `${t.mektupNo} · ${t.cari.unvan} (${tarihTR(t.vadeTarihi)})`).join(" · ")} <Link href="/finans/teminat" className="underline">Teminatlar</Link>
            </Uyari>
          )}
        </div>
      )}

      <Kart className="mb-5" baslik="Nakit akışı" aciklama={`Geçmiş aylar gerçekleşen, bu ay ve sonrası beklenen. Kümülatif bakiye bugünkü TL banka + kasa (${formatPara(na.mevcut)}) ile başlar; vadesi geçmiş alacak/borçlar bu aya yazılır.`} govdeSinifi="p-0 sm:p-0">
        <Tablo>
          <thead><tr><th>Ay</th><th className="text-right">Giriş</th><th className="text-right">Çıkış</th><th className="text-right">Net</th><th className="text-right">Kümülatif</th></tr></thead>
          <tbody className="rakam">
            {na.aylar.map((a) => {
              const gecmis = a < na.bugunAy;
              const g = gecmis ? na.gercek.giris.get(a)! : na.beklenen.giris.get(a)!;
              const c = gecmis ? na.gercek.cikis.get(a)! : na.beklenen.cikis.get(a)!;
              if (!gecmis) kum = kum.add(g).sub(c);
              return (
                <tr key={a} className={clsx(a === na.bugunAy && "bg-marka-50", gecmis && "text-slate-500")}>
                  <td className="whitespace-nowrap">{ayAd(a)} {gecmis ? <span className="text-xs">(gerçek)</span> : a === na.bugunAy ? <span className="text-xs font-semibold text-marka-700">bu ay</span> : ""}</td>
                  <td className="text-right text-emerald-700">{g.isZero() ? "—" : formatPara(g)}</td>
                  <td className="text-right text-red-600">{c.isZero() ? "—" : formatPara(c)}</td>
                  <td className="text-right"><Tutar v={g.sub(c)} renkli /></td>
                  <td className="text-right font-medium">{gecmis ? "" : <Tutar v={kum} renkli />}</td>
                </tr>
              );
            })}
          </tbody>
        </Tablo>
      </Kart>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Kart baslik="Beklenen kalemler" aciklama="İlk 15 kayıt (vade sırasıyla)" govdeSinifi="p-0 sm:p-0">
          {na.kalem.length === 0 ? <p className="p-4 text-sm text-slate-500">Bekleyen tahsilat/ödeme yok.</p> : (
            <Tablo>
              <thead><tr><th>Vade</th><th>Kalem</th><th className="text-right">Tutar</th></tr></thead>
              <tbody className="rakam">
                {na.kalem.slice(0, 15).map((k, i) => (
                  <tr key={i}><td className="whitespace-nowrap">{tarihTR(k.tarih)}</td><td><span className="text-xs text-slate-500">{k.tur}</span> {k.aciklama}</td><td className={clsx("text-right", k.yon === "giris" ? "text-emerald-700" : "text-red-600")}>{k.yon === "giris" ? "+" : "−"} {formatPara(k.tutar)}</td></tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>
        <Kart baslik="Proje bazında gelir - gider" aciklama="Projeye bağlanmış gerçekleşen tahsilat ve ödemeler" govdeSinifi="p-0 sm:p-0">
          {proje.length === 0 ? <p className="p-4 text-sm text-slate-500">Projeye bağlı hareket yok.</p> : (
            <Tablo>
              <thead><tr><th>Proje</th><th className="text-right">Gelir</th><th className="text-right">Gider</th><th className="text-right">Net</th></tr></thead>
              <tbody className="rakam">
                {proje.map((p) => <tr key={p.id}><td>{p.ad}</td><td className="text-right">{formatPara(p.giris)}</td><td className="text-right">{formatPara(p.cikis)}</td><td className="text-right font-medium"><Tutar v={p.net} renkli /></td></tr>)}
              </tbody>
            </Tablo>
          )}
        </Kart>
      </div>
    </>
  );
}
