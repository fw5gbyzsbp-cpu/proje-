import Link from "next/link";
import { Download, FileText, FolderOpen, History, Trash2, Upload } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { dokumanSil, dokumanYukle } from "@/modules/dokuman/actions";
import { MAKS_DOSYA_MB, VARSAYILAN_KLASORLER } from "@/modules/dokuman/depo";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Rozet, SayfaBasligi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Dokümanlar" };

const boyut = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export default async function Dokumanlar({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ klasor?: string; asama?: string; gecmis?: string }> }) {
  const { projeId } = await params;
  const q = await searchParams;
  const { u, proje } = await projeSayfasi(projeId, "dokuman:goruntule");
  const yonet = projeYetkisiVar(u, projeId, "dokuman:yonet");
  const [dosyalar, asamalar, yukleyenler] = await Promise.all([
    prisma.dosya.findMany({ where: { projeId, deletedAt: null }, orderBy: [{ klasor: "asc" }, { ad: "asc" }, { surum: "desc" }] }),
    prisma.projeAsamasi.findMany({ where: { projeId }, select: { id: true, ad: true }, orderBy: [{ grup: "asc" }, { siraNo: "asc" }] }),
    prisma.user.findMany({ select: { id: true, adSoyad: true } }),
  ]);
  const kisi = new Map(yukleyenler.map((k) => [k.id, k.adSoyad]));
  const asamaAd = new Map(asamalar.map((a) => [a.id, a.ad]));
  const klasorler = [...new Set([...VARSAYILAN_KLASORLER, ...dosyalar.map((d) => d.klasor)])];
  const sayac = new Map<string, number>();
  dosyalar.filter((d) => d.sonSurum).forEach((d) => sayac.set(d.klasor, (sayac.get(d.klasor) ?? 0) + 1));
  const liste = dosyalar.filter((d) => d.sonSurum && (!q.klasor || d.klasor === q.klasor) && (!q.asama || d.asamaId === q.asama));
  const eskiSurumler = (d: (typeof dosyalar)[number]) => dosyalar.filter((x) => !x.sonSurum && x.klasor === d.klasor && x.ad === d.ad);
  const base = `/projeler/${projeId}/dokumanlar`;

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Dokümanlar"
        aciklama="Sözleşme, ruhsat, tutanak, çizim ve fotoğraflar. Aynı ada sahip dosya yüklenirse yeni sürüm olarak saklanır."
      />
      {yonet && (
        <Kart className="mb-5">
          <Acilir acik={!!q.asama} ozet={<span className={butonSinifi("birincil")}><Upload className="size-4" /> Dosya yükle</span>}>
            <EylemFormu eylem={dokumanYukle} sifirla className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input type="hidden" name="projeId" value={projeId} />
              <Alan etiket="Dosyalar" zorunlu ipucu={`Birden çok seçilebilir · en fazla ${MAKS_DOSYA_MB} MB`} className="sm:col-span-2"><Girdi type="file" name="dosya" multiple required className="file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1" /></Alan>
              <Alan etiket="Klasör"><Secim name="klasor" defaultValue={q.klasor ?? "Diğer"}>{klasorler.map((k) => <option key={k}>{k}</option>)}</Secim></Alan>
              <Alan etiket="veya yeni klasör"><Girdi name="yeniKlasor" placeholder="Klasör adı" /></Alan>
              <Alan etiket="İlgili aşama"><Secim name="asamaId" defaultValue={q.asama ?? ""}><option value="">—</option>{asamalar.map((a) => <option key={a.id} value={a.id}>{a.ad}</option>)}</Secim></Alan>
              <Alan etiket="Açıklama" className="sm:col-span-2"><Girdi name="aciklama" /></Alan>
              <div className="flex items-end"><GonderButonu><Upload className="size-4" /> Yükle</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        <Kart govdeSinifi="p-2">
          <nav className="flex flex-row flex-wrap gap-1 lg:flex-col">
            <Link href={base} className={clsx("flex items-center gap-2 rounded-lg px-3 py-2 text-sm", !q.klasor && !q.asama ? "bg-slate-900 text-white" : "hover:bg-slate-100")}><FolderOpen className="size-4" /> Tümü <span className="ml-auto text-xs opacity-70">{dosyalar.filter((d) => d.sonSurum).length}</span></Link>
            {klasorler.map((k) => (
              <Link key={k} href={`${base}?klasor=${encodeURIComponent(k)}`} className={clsx("flex items-center gap-2 rounded-lg px-3 py-2 text-sm", q.klasor === k ? "bg-slate-900 text-white" : "hover:bg-slate-100")}>
                <FolderOpen className="size-4" /> {k} <span className="ml-auto text-xs opacity-70">{sayac.get(k) ?? 0}</span>
              </Link>
            ))}
          </nav>
        </Kart>
        <Kart className="lg:col-span-3" govdeSinifi="p-0 sm:p-0" baslik={q.asama ? `Aşama: ${asamaAd.get(q.asama) ?? ""}` : q.klasor ?? "Tüm dokümanlar"}>
          {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Bu klasörde dosya yok" /></div> : (
            <Tablo>
              <thead><tr><th className="min-w-56">Dosya</th><th className="hidden sm:table-cell">Klasör</th><th className="hidden md:table-cell">Yükleyen</th><th className="text-right">Boyut</th><th /></tr></thead>
              <tbody>
                {liste.map((d) => {
                  const eski = eskiSurumler(d);
                  return (
                    <tr key={d.id}>
                      <td>
                        <a href={`/api/dosya/${d.id}`} className="inline-flex items-center gap-2 font-medium text-marka-700 hover:underline"><FileText className="size-4 shrink-0" /> {d.ad}</a>
                        {d.surum > 1 && <span className="ml-2"><Rozet renk="mavi">v{d.surum}</Rozet></span>}
                        <div className="text-xs text-slate-500">{zamanTR(d.createdAt)}{d.aciklama ? ` · ${d.aciklama}` : ""}{d.asamaId ? ` · ${asamaAd.get(d.asamaId) ?? ""}` : ""}</div>
                        {eski.length > 0 && (
                          <details className="mt-1">
                            <summary className="inline-flex items-center gap-1 text-xs text-slate-500"><History className="size-3" /> {eski.length} eski sürüm</summary>
                            <ul className="mt-1 space-y-0.5 text-xs">{eski.map((e) => <li key={e.id}><a className="text-marka-700 hover:underline" href={`/api/dosya/${e.id}`}>v{e.surum}</a> · {zamanTR(e.createdAt)} · {kisi.get(e.yukleyenId ?? "") ?? "—"}</li>)}</ul>
                          </details>
                        )}
                      </td>
                      <td className="hidden sm:table-cell">{d.klasor}</td>
                      <td className="hidden md:table-cell">{kisi.get(d.yukleyenId ?? "") ?? "—"}</td>
                      <td className="whitespace-nowrap text-right text-xs">{boyut(d.boyut)}</td>
                      <td className="whitespace-nowrap text-right">
                        <a href={`/api/dosya/${d.id}`} download className="inline-block rounded p-1.5 text-slate-500 hover:bg-slate-100" title="İndir"><Download className="size-3.5" /></a>
                        {yonet && (
                          <EylemFormu eylem={dokumanSil} onay={`"${d.ad}" tüm sürümleriyle silinsin mi?`} mesajGizle className="inline">
                            <input type="hidden" name="id" value={d.id} />
                            <button className="rounded p-1.5 hover:bg-slate-100" title="Sil" aria-label="Sil"><Trash2 className="size-3.5 text-red-600" /></button>
                          </EylemFormu>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Tablo>
          )}
        </Kart>
      </div>
    </>
  );
}
