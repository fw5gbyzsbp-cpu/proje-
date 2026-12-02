import Link from "next/link";
import { FileSpreadsheet, Lock, Unlock } from "lucide-react";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { aylikPuantaj } from "@/modules/puantaj/aylik";
import { ayKapat } from "@/modules/puantaj/actions";
import { PUANTAJ_KODU } from "@/modules/saha/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { BosDurum, ButonLink, Kart, SayfaBasligi, Uyari, butonSinifi, clsx } from "@/components/ui";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Aylık Puantaj" };

const ayEkle = (k: string, n: number) => { const [y, m] = k.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`; };

export default async function AylikPuantaj({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ ay?: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const a = await aylikPuantaj(projeId, (await searchParams).ay);
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const ik = projeYetkisiVar(u, projeId, "personel:yonet");
  const yol = `/projeler/${projeId}/puantaj/aylik`;
  const ayAdi = new Date(a.bas).toLocaleDateString("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
  const haftaSonu = (g: number) => [0, 6].includes(new Date(Date.UTC(a.yil, a.ay - 1, g)).getUTCDay());
  const toplam = a.satirlar.reduce((t, s) => ({ gun: t.gun.add(s.calisilanGun), mesai: t.mesai.add(s.mesaiSaat), tutar: t.tutar.add(s.tutar) }), { gun: d(0), mesai: d(0), tutar: d(0) });

  return (
    <>
      <SayfaBasligi
        ust={<><Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link> / <Link href={`/projeler/${projeId}/puantaj`} className="hover:underline">Günlük Puantaj</Link></>}
        baslik={`Aylık Puantaj — ${ayAdi}`}
        eylem={<>
          <ButonLink href={`${yol}?ay=${ayEkle(a.anahtar, -1)}`} kucuk>◀ Önceki ay</ButonLink>
          <ButonLink href={`${yol}?ay=${ayEkle(a.anahtar, 1)}`} kucuk>Sonraki ay ▶</ButonLink>
        </>}
      />
      <Kart className="mb-4" govdeSinifi="flex flex-wrap items-center gap-2">
        <a href={`/api/puantaj/aylik?projeId=${projeId}&ay=${a.anahtar}`} className={butonSinifi("ikincil")}><FileSpreadsheet className="size-4" /> Excel indir</a>
        {ik && <a href={`/api/puantaj/aylik?projeId=${projeId}&ay=${a.anahtar}&bicim=bordro`} className={butonSinifi("ikincil")}><FileSpreadsheet className="size-4" /> Bordro aktarım dosyası</a>}
        {ik && (
          <EylemFormu eylem={ayKapat} className="ml-auto" onay={a.kapanis ? "Ay tekrar açılsın mı? Puantajlar yeniden değiştirilebilir olacak." : "Ay kapatılsın mı? Bu aya ait puantajlar artık değiştirilemez."}>
            <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="ay" value={a.anahtar} />
            {a.kapanis
              ? <GonderButonu tur="ikincil" name="islem" value="ac"><Unlock className="size-4" /> Ayı tekrar aç</GonderButonu>
              : <GonderButonu name="islem" value="kapat"><Lock className="size-4" /> Ayı kapat</GonderButonu>}
          </EylemFormu>
        )}
      </Kart>
      {a.kapanis && <div className="mb-4"><Uyari><Lock className="mr-1 inline size-4" />Bu ay {zamanTR(a.kapanis.kapanis)} tarihinde kapatıldı.</Uyari></div>}
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {Object.values(PUANTAJ_KODU).map((k) => <span key={k.kisa} className={clsx("rounded px-1.5 py-0.5", k.renk)}>{k.kisa} {k.ad}</span>)}
        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">½ yarım gün</span>
      </div>
      <Kart govdeSinifi="p-0 sm:p-0">
        {a.satirlar.length === 0 ? <div className="p-4"><BosDurum baslik="Bu ay için puantaj yok" /></div> : (
          <div className="overflow-x-auto">
            <table className="rakam min-w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left">Personel</th>
                  {Array.from({ length: a.gunSayisi }, (_, i) => <th key={i} className={clsx("w-7 px-0.5 py-2 text-center font-medium", haftaSonu(i + 1) && "bg-slate-100")}>{i + 1}</th>)}
                  <th className="px-2 py-2 text-right">Gün</th><th className="px-2 py-2 text-right">İzin</th><th className="px-2 py-2 text-right">Mesai</th>
                  {fiyat && <th className="px-3 py-2 text-right">Tutar</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {a.satirlar.map((s) => (
                  <tr key={s.personelId}>
                    <td className="sticky left-0 z-10 max-w-44 truncate bg-white px-3 py-1.5"><div className="truncate font-medium">{s.adSoyad}</div><div className="truncate text-[11px] text-slate-500">{s.meslek}{s.taseron ? ` · ${s.taseron}` : ""}</div></td>
                    {s.gunler.map((k, i) => (
                      <td key={i} className={clsx("px-0.5 py-1 text-center", haftaSonu(i + 1) && "bg-slate-50")}>
                        {k && <span className={clsx("inline-block min-w-6 rounded px-0.5", PUANTAJ_KODU[k].renk)}>{k === "CALISTI" && s.gunDegerleri[i] === 0.5 ? "½" : PUANTAJ_KODU[k].kisa}</span>}
                      </td>
                    ))}
                    <td className="px-2 text-right font-medium">{formatMiktar(s.calisilanGun)}</td>
                    <td className="px-2 text-right">{formatMiktar(s.ucretliIzin)}</td>
                    <td className="px-2 text-right">{formatMiktar(s.mesaiSaat)}</td>
                    {fiyat && <td className="whitespace-nowrap px-3 text-right">{formatPara(s.tutar)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 font-semibold">
                <tr><td className="sticky left-0 bg-white px-3 py-2">Toplam · {a.satirlar.length} kişi</td><td colSpan={a.gunSayisi} />
                  <td className="px-2 text-right">{formatMiktar(toplam.gun)}</td><td /><td className="px-2 text-right">{formatMiktar(toplam.mesai)}</td>
                  {fiyat && <td className="whitespace-nowrap px-3 text-right">{formatPara(toplam.tutar)}</td>}</tr>
              </tfoot>
            </table>
          </div>
        )}
      </Kart>
    </>
  );
}
