import Link from "next/link";
import { CheckCircle2, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { DolayliHesapTipi, DolayliKategori, type DolayliMaliyetKalemi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { dolayliKalemKaydet, dolayliKalemSil, planGecerliYap, planGuncelle, planOlustur } from "@/modules/dolayli/actions";
import { dolayliKalemTutari } from "@/modules/dolayli/hesap";
import { projeButceOzeti } from "@/modules/kesif/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, ButonLink, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi, clsx } from "@/components/ui";
import { DOLAYLI_HESAP, DOLAYLI_KATEGORI, MALIYET_ASAMASI } from "@/lib/etiket";
import { d, formatMiktar, formatPara, formatYuzde } from "@/lib/para";

export const metadata = { title: "Dolaylı Maliyetler" };

export default async function Dolayli({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ plan?: string; duzenle?: string }> }) {
  const { projeId } = await params;
  const q = await searchParams;
  const { u, proje } = await projeSayfasi(projeId, "teklif:goruntule");
  const yonet = projeYetkisiVar(u, projeId, "teklif:yonet");
  const planlar = await prisma.dolayliMaliyetPlani.findMany({
    where: { projeId }, include: { kalemler: { orderBy: { siraNo: "asc" } }, teklifler: { select: { teklifNo: true, durum: true } } }, orderBy: { revizyonNo: "asc" },
  });
  const plan = planlar.find((p) => p.id === q.plan) ?? planlar.at(-1);
  // ORAN tipi kalemler için referans doğrudan maliyet: geçerli bütçe, yoksa son teklifin doğrudan maliyeti
  const [ozet, sonTeklif] = await Promise.all([projeButceOzeti(projeId), prisma.projeTeklifi.findFirst({ where: { projeId }, orderBy: { teklifNo: "desc" } })]);
  const dogrudan = !ozet.butce.toplam.isZero() ? ozet.butce.toplam : d(sonTeklif?.dogrudanMaliyet ?? 0);
  const kilit = plan?.teklifler.find((t) => t.durum !== "TASLAK");
  const duzenlenebilir = yonet && plan && !kilit;
  const duzenlenen = plan?.kalemler.find((k) => k.id === q.duzenle);
  const tutarlar = plan ? plan.kalemler.map((k) => dolayliKalemTutari(k, plan.sureAy, dogrudan)) : [];
  const toplam = tutarlar.reduce((t, x) => t.add(x), d(0));
  const kategoriToplam = new Map<string, ReturnType<typeof d>>();
  plan?.kalemler.forEach((k, i) => kategoriToplam.set(k.kategori, (kategoriToplam.get(k.kategori) ?? d(0)).add(tutarlar[i])));
  const base = `/projeler/${projeId}/dolayli`;

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Dolaylı Maliyetler"
        aciklama="Şantiye personeli, kurulum, enerji, sigorta, teminat ve genel giderler. Teklifte doğrudan maliyete eklenir."
        eylem={<ButonLink href={`/projeler/${projeId}/teklifler`}>Teklifler</ButonLink>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {planlar.map((p) => (
          <Link key={p.id} href={`${base}?plan=${p.id}`} className={clsx("inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1", p.id === plan?.id ? "bg-slate-900 text-white ring-slate-900" : "bg-white ring-slate-200 hover:ring-slate-400")}>
            Plan-{p.revizyonNo} {p.gecerliButce && <CheckCircle2 className="size-4 text-emerald-500" aria-label="Bütçede" />}
          </Link>
        ))}
        {yonet && (
          <Acilir ozet={<span className={butonSinifi(planlar.length ? "ikincil" : "birincil", true)}><Plus className="size-3.5" /> {planlar.length ? "Yeni plan revizyonu" : "Dolaylı maliyet planı oluştur"}</span>}>
            <EylemFormu eylem={planOlustur} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-slate-200 sm:grid-cols-4">
              <input type="hidden" name="projeId" value={projeId} />
              <Alan etiket="Proje süresi (ay)" zorunlu ipucu="Aylık kalemlerin varsayılan süresi"><SayiGirdi name="sureAy" defaultValue={plan ? String(plan.sureAy) : "18"} required /></Alan>
              <Alan etiket="Aşama"><Secim name="asama" defaultValue={plan?.asama ?? "TEKLIF"}><option value="TEKLIF">Teklif maliyeti</option><option value="UYGULAMA">Uygulama bütçesi</option></Secim></Alan>
              <Alan etiket="Açıklama"><Girdi name="aciklama" /></Alan>
              {plan && <Alan etiket="Kalemleri kopyala"><Secim name="kaynakPlanId" defaultValue={plan.id}><option value="">Boş plan</option>{planlar.map((p) => <option key={p.id} value={p.id}>Plan-{p.revizyonNo}</option>)}</Secim></Alan>}
              <div><GonderButonu kucuk><Copy className="size-3.5" /> Oluştur</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        )}
      </div>

      {!plan ? (
        <Kart><BosDurum baslik="Dolaylı maliyet planı yok" aciklama="Şantiye giderlerini aylık tutar × süre, götürü veya doğrudan maliyetin yüzdesi olarak girebilirsiniz." /></Kart>
      ) : (
        <>
          <Kart className="mb-5" govdeSinifi="flex flex-wrap items-center gap-3">
            <Rozet renk={MALIYET_ASAMASI[plan.asama].renk}>{MALIYET_ASAMASI[plan.asama].ad}</Rozet>
            {plan.gecerliButce && <Rozet renk="yesil">Proje bütçesinde</Rozet>}
            <span className="text-sm text-slate-600">Süre {formatMiktar(plan.sureAy)} ay{plan.aciklama ? ` · ${plan.aciklama}` : ""}</span>
            <span className="rakam ml-auto text-sm">Toplam: <b>{formatPara(toplam)}</b>{!dogrudan.isZero() && <span className="text-slate-500"> · doğrudan maliyetin {formatYuzde(toplam.div(dogrudan).mul(100))}</span>}</span>
            {yonet && !plan.gecerliButce && (
              <EylemFormu eylem={planGecerliYap} mesajGizle>
                <input type="hidden" name="planId" value={plan.id} />
                <GonderButonu kucuk tur="ikincil"><CheckCircle2 className="size-3.5" /> Proje bütçesine dahil et</GonderButonu>
              </EylemFormu>
            )}
          </Kart>
          {kilit && <div className="mb-4"><Uyari>Plan-{plan.revizyonNo}, Teklif-{kilit.teklifNo} içinde kullanıldığı için kilitli. Değişiklik için yeni plan revizyonu oluşturun.</Uyari></div>}

          {duzenlenebilir && (
            <Kart className="mb-5" baslik={duzenlenen ? `Düzenle: ${duzenlenen.tanim}` : "Kalem ekle"} eylem={duzenlenen && <ButonLink kucuk tur="hayalet" href={`${base}?plan=${plan.id}`}>Vazgeç</ButonLink>}>
              <DolayliKalemFormu key={duzenlenen?.id ?? "yeni"} planId={plan.id} kalem={duzenlenen} />
              <EylemFormu eylem={planGuncelle} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
                <input type="hidden" name="planId" value={plan.id} />
                <Alan etiket="Plan süresi (ay)"><SayiGirdi name="sureAy" defaultValue={String(plan.sureAy)} className="w-28" /></Alan>
                <Alan etiket="Plan açıklaması"><Girdi name="aciklama" defaultValue={plan.aciklama ?? ""} /></Alan>
                <GonderButonu tur="ikincil" kucuk>Planı güncelle</GonderButonu>
              </EylemFormu>
            </Kart>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Kart className="lg:col-span-2" govdeSinifi="p-0 sm:p-0">
              {plan.kalemler.length === 0 ? <div className="p-4"><BosDurum baslik="Kalem yok" /></div> : (
                <Tablo>
                  <thead><tr><th>Kategori</th><th className="min-w-48">Tanım</th><th>Hesap</th><th className="text-right">Tutar</th>{duzenlenebilir && <th />}</tr></thead>
                  <tbody className="rakam">
                    {plan.kalemler.map((k, i) => (
                      <tr key={k.id} className={k.id === q.duzenle ? "bg-marka-50" : ""}>
                        <td className="text-xs text-slate-600">{DOLAYLI_KATEGORI[k.kategori]}</td>
                        <td>{k.tanim}{k.aciklama && <div className="text-xs text-slate-500">{k.aciklama}</div>}</td>
                        <td className="whitespace-nowrap text-xs text-slate-600">
                          {k.hesapTipi === "AYLIK" ? `${formatPara(k.aylikTutar)} × ${formatMiktar(k.ayAdedi ?? plan.sureAy)} ay` : k.hesapTipi === "ORAN" ? `doğrudanın %${formatMiktar(k.oran)}'i` : "götürü"}
                        </td>
                        <td className="text-right font-medium">{formatPara(tutarlar[i])}</td>
                        {duzenlenebilir && (
                          <td className="whitespace-nowrap text-right">
                            <Link href={`${base}?plan=${plan.id}&duzenle=${k.id}`} className="inline-block rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Düzenle"><Pencil className="size-3.5" /></Link>
                            <EylemFormu eylem={dolayliKalemSil} onay={`"${k.tanim}" silinsin mi?`} mesajGizle className="inline">
                              <input type="hidden" name="id" value={k.id} />
                              <button className="rounded p-1.5 hover:bg-slate-100" title="Sil" aria-label="Sil"><Trash2 className="size-3.5 text-red-600" /></button>
                            </EylemFormu>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="rakam"><tr><td colSpan={3}>Toplam dolaylı maliyet</td><td className="text-right">{formatPara(toplam)}</td>{duzenlenebilir && <td />}</tr></tfoot>
                </Tablo>
              )}
            </Kart>
            <Kart baslik="Kategori dağılımı" govdeSinifi="space-y-2">
              {[...kategoriToplam].sort((a, b) => b[1].cmp(a[1])).map(([k, v]) => (
                <div key={k}>
                  <div className="flex justify-between text-sm"><span>{DOLAYLI_KATEGORI[k as DolayliKategori]}</span><span className="rakam">{formatPara(v)}</span></div>
                  <div className="mt-1 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-marka-500" style={{ width: `${toplam.isZero() ? 0 : v.div(toplam).mul(100).toNumber()}%` }} /></div>
                </div>
              ))}
              {kategoriToplam.size === 0 && <p className="text-sm text-slate-500">—</p>}
            </Kart>
          </div>
        </>
      )}
    </>
  );
}

function DolayliKalemFormu({ planId, kalem }: { planId: string; kalem?: DolayliMaliyetKalemi }) {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return (
    <EylemFormu eylem={dolayliKalemKaydet} sifirla={!kalem} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="planId" value={planId} />
      {kalem && <input type="hidden" name="id" value={kalem.id} />}
      <Alan etiket="Kategori" zorunlu><Secim name="kategori" defaultValue={kalem?.kategori ?? ""} required><option value="">—</option>{Object.values(DolayliKategori).map((k) => <option key={k} value={k}>{DOLAYLI_KATEGORI[k]}</option>)}</Secim></Alan>
      <Alan etiket="Tanım" zorunlu className="lg:col-span-2"><Girdi name="tanim" defaultValue={kalem?.tanim} placeholder="Örn. Şantiye şefi maaşı (SGK dahil)" required /></Alan>
      <Alan etiket="Hesap tipi"><Secim name="hesapTipi" defaultValue={kalem?.hesapTipi ?? "AYLIK"}>{Object.values(DolayliHesapTipi).map((h) => <option key={h} value={h}>{DOLAYLI_HESAP[h]}</option>)}</Secim></Alan>
      <Alan etiket="Aylık tutar (₺)" ipucu="Aylık × süre"><SayiGirdi name="aylikTutar" defaultValue={s(kalem?.aylikTutar)} /></Alan>
      <Alan etiket="Ay adedi" ipucu="Boşsa planın süresi"><SayiGirdi name="ayAdedi" defaultValue={s(kalem?.ayAdedi)} /></Alan>
      <Alan etiket="Götürü tutar (₺)"><SayiGirdi name="tutar" defaultValue={s(kalem?.tutar)} /></Alan>
      <Alan etiket="Oran (%)" ipucu="Doğrudan maliyetin yüzdesi"><SayiGirdi name="oran" defaultValue={s(kalem?.oran)} /></Alan>
      <Alan etiket="Açıklama" className="sm:col-span-2 lg:col-span-3"><Girdi name="aciklama" defaultValue={s(kalem?.aciklama)} /></Alan>
      <div className="flex items-end"><GonderButonu>{kalem ? "Kaydet" : <><Plus className="size-4" /> Ekle</>}</GonderButonu></div>
    </EylemFormu>
  );
}
