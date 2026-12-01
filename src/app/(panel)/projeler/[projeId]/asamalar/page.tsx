import Link from "next/link";
import { Paperclip, Plus, Trash2 } from "lucide-react";
import { AsamaDurumu, AsamaGrubu } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { asamaEkle, asamaGuncelle, asamaSil, sablonUygula } from "@/modules/asama/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Rozet, SayfaBasligi, Secim, butonSinifi, clsx } from "@/components/ui";
import { ASAMA_DURUM, ASAMA_GRUBU, PROJE_DURUM, tarihInput, tarihTR } from "@/lib/etiket";

export const metadata = { title: "Proje Aşamaları" };

export default async function Asamalar({ params }: { params: Promise<{ projeId: string }> }) {
  const { projeId } = await params;
  const { u, proje } = await projeSayfasi(projeId);
  const yonet = projeYetkisiVar(u, projeId, "asama:yonet");
  const [asamalar, kullanicilar] = await Promise.all([
    prisma.projeAsamasi.findMany({ where: { projeId }, include: { sorumlu: true, _count: { select: { dosyalar: { where: { deletedAt: null, sonSurum: true } } } } }, orderBy: [{ grup: "asc" }, { siraNo: "asc" }] }),
    yonet ? prisma.user.findMany({ where: { aktif: true }, select: { id: true, adSoyad: true }, orderBy: { adSoyad: "asc" } }) : [],
  ]);
  const sayilan = asamalar.filter((a) => a.durum !== "GEREKMIYOR");
  const biten = sayilan.filter((a) => a.durum === "TAMAMLANDI").length;
  const bugun = new Date();

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Proje Aşamaları"
        aciklama="Sözleşme sürecinden kesin kabule kadar kilometre taşları"
        eylem={<Rozet renk={PROJE_DURUM[proje.durum].renk}>{PROJE_DURUM[proje.durum].ad}</Rozet>}
      />
      {asamalar.length === 0 ? (
        <Kart>
          <BosDurum baslik="Aşama listesi yok" aciklama="Teklif kabul edildiğinde otomatik oluşur. Doğrudan başlayan projeler için standart listeyi şimdi ekleyebilirsiniz.">
            {yonet && <EylemFormu eylem={sablonUygula}><input type="hidden" name="projeId" value={projeId} /><GonderButonu>Standart aşamaları ekle</GonderButonu></EylemFormu>}
          </BosDurum>
        </Kart>
      ) : (
        <>
          <Kart className="mb-5">
            <div className="flex items-center justify-between text-sm"><span>İlerleme</span><span className="rakam font-medium">{biten} / {sayilan.length}</span></div>
            <div className="mt-2 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-emerald-500" style={{ width: `${sayilan.length ? (biten / sayilan.length) * 100 : 0}%` }} /></div>
          </Kart>
          <div className="space-y-5">
            {Object.values(AsamaGrubu).map((g) => {
              const liste = asamalar.filter((a) => a.grup === g);
              if (liste.length === 0) return null;
              return (
                <Kart key={g} baslik={ASAMA_GRUBU[g]} govdeSinifi="p-0 sm:p-0">
                  <ul className="divide-y divide-slate-100">
                    {liste.map((a) => {
                      const gecikti = a.durum !== "TAMAMLANDI" && a.durum !== "GEREKMIYOR" && a.planlananTarih && a.planlananTarih < bugun;
                      return (
                        <li key={a.id} className="px-4 py-3">
                          <details>
                            <summary className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex min-w-0 items-baseline gap-2">
                                <span className={clsx("size-2.5 shrink-0 rounded-full", a.durum === "TAMAMLANDI" ? "bg-emerald-500" : a.durum === "DEVAM_EDIYOR" ? "bg-amber-400" : a.durum === "GEREKMIYOR" ? "bg-slate-300" : "bg-slate-200 ring-1 ring-slate-400")} />
                                <span className={clsx("font-medium", a.durum === "GEREKMIYOR" && "text-slate-400 line-through")}>{a.ad}</span>
                              </span>
                              <Rozet renk={ASAMA_DURUM[a.durum].renk}>{ASAMA_DURUM[a.durum].ad}</Rozet>
                              {gecikti && <Rozet renk="kirmizi">Gecikti</Rozet>}
                              {a._count.dosyalar > 0 && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Paperclip className="size-3" />{a._count.dosyalar}</span>}
                              <span className="ml-auto text-xs text-slate-500">
                                {a.gerceklesenTarih ? `Gerçekleşen ${tarihTR(a.gerceklesenTarih)}` : a.planlananTarih ? `Plan ${tarihTR(a.planlananTarih)}` : ""}
                                {a.sorumlu && ` · ${a.sorumlu.adSoyad}`}
                              </span>
                            </summary>
                            {yonet ? (
                              <EylemFormu eylem={asamaGuncelle} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                <input type="hidden" name="id" value={a.id} />
                                <Alan etiket="Durum"><Secim name="durum" defaultValue={a.durum}>{Object.values(AsamaDurumu).map((x) => <option key={x} value={x}>{ASAMA_DURUM[x].ad}</option>)}</Secim></Alan>
                                <Alan etiket="Planlanan tarih"><Girdi type="date" name="planlananTarih" defaultValue={tarihInput(a.planlananTarih)} /></Alan>
                                <Alan etiket="Gerçekleşen tarih"><Girdi type="date" name="gerceklesenTarih" defaultValue={tarihInput(a.gerceklesenTarih)} /></Alan>
                                <Alan etiket="Sorumlu"><Secim name="sorumluId" defaultValue={a.sorumluId ?? ""}><option value="">—</option>{kullanicilar.map((k) => <option key={k.id} value={k.id}>{k.adSoyad}</option>)}</Secim></Alan>
                                <Alan etiket="Not"><Girdi name="aciklama" defaultValue={a.aciklama ?? ""} /></Alan>
                                <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
                                  <GonderButonu kucuk>Kaydet</GonderButonu>
                                  <Link href={`/projeler/${projeId}/dokumanlar?asama=${a.id}`} className={butonSinifi("hayalet", true)}><Paperclip className="size-3.5" /> Belgeler</Link>
                                </div>
                              </EylemFormu>
                            ) : a.aciklama ? <p className="mt-2 text-sm text-slate-600">{a.aciklama}</p> : null}
                            {yonet && !a.kod && (
                              <EylemFormu eylem={asamaSil} onay={`"${a.ad}" silinsin mi?`} mesajGizle className="mt-2">
                                <input type="hidden" name="id" value={a.id} />
                                <button className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"><Trash2 className="size-3" /> Aşamayı sil</button>
                              </EylemFormu>
                            )}
                          </details>
                        </li>
                      );
                    })}
                  </ul>
                </Kart>
              );
            })}
          </div>
          {yonet && (
            <Kart className="mt-5">
              <Acilir ozet={<span className={butonSinifi("ikincil")}><Plus className="size-4" /> Özel aşama ekle</span>}>
                <EylemFormu eylem={asamaEkle} sifirla className="grid gap-3 sm:grid-cols-4">
                  <input type="hidden" name="projeId" value={projeId} />
                  <Alan etiket="Grup"><Secim name="grup">{Object.values(AsamaGrubu).map((g) => <option key={g} value={g}>{ASAMA_GRUBU[g]}</option>)}</Secim></Alan>
                  <Alan etiket="Aşama adı" zorunlu className="sm:col-span-2"><Girdi name="ad" placeholder="Örn. İtfaiye uygunluk raporu" required /></Alan>
                  <Alan etiket="Planlanan tarih"><Girdi type="date" name="planlananTarih" /></Alan>
                  <div><GonderButonu>Ekle</GonderButonu></div>
                </EylemFormu>
              </Acilir>
            </Kart>
          )}
        </>
      )}
    </>
  );
}
