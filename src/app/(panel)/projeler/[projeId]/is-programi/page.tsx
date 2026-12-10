import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { aktiviteKaydet, aktiviteSil, bagEkle, bagSil, ilerlemeGir, imalattanIlerleme } from "@/modules/program/actions";
import { BAG_TIPI, programVerisi } from "@/modules/program/service";
import { gunTarih } from "@/modules/program/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { SEgrisi } from "./egri";

export const metadata = { title: "İş Programı" };

const tr = (g: number) => gunTarih(g).toLocaleDateString("tr-TR", { timeZone: "UTC" });
const iso = (g: number) => gunTarih(g).toISOString().slice(0, 10);
const yz = (v: number) => `%${v.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
type Veri = Awaited<ReturnType<typeof programVerisi>>;
type Satir = Veri["satirlar"][number];

function AktiviteFormu({ projeId, a, ustler, kalemler }: { projeId: string; a?: Satir; ustler: Satir[]; kalemler: { id: string; tanim: string; pozNo: string | null }[] }) {
  return (
    <EylemFormu eylem={aktiviteKaydet} sifirla={!a} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
      <input type="hidden" name="projeId" value={projeId} />
      {a && <input type="hidden" name="id" value={a.id} />}
      <Alan etiket="Kod" zorunlu><Girdi name="kod" defaultValue={a?.kod} placeholder="A-110" required /></Alan>
      <Alan etiket="Aktivite adı" zorunlu><Girdi name="ad" defaultValue={a?.ad} placeholder="Bodrum kat perdeleri" required /></Alan>
      <Alan etiket="Üst aktivite (özet)"><Secim name="parentId" defaultValue={a?.parentId ?? ""}><option value="">— (en üst seviye)</option>{ustler.filter((u) => u.id !== a?.id).map((u) => <option key={u.id} value={u.id}>{"· ".repeat(u.derinlik)}{u.kod} {u.ad}</option>)}</Secim></Alan>
      <Alan etiket="Başlangıç" ipucu={a?.ozet ? "Özette alt işlerden gelir" : "Öncülü varsa bağımlılıktan hesaplanır"}><Girdi type="date" name="planBaslangic" defaultValue={a ? iso(a.bas) : undefined} required /></Alan>
      <Alan etiket="Süre (takvim günü)" zorunlu><SayiGirdi name="sureGun" defaultValue={a ? String(a.sureGun) : undefined} placeholder="30" required /></Alan>
      <Alan etiket="Keşif kalemi" ipucu="Ağırlık ve imalattan ilerleme için"><Secim name="kesifKalemiId" defaultValue={a?.kesifKalemiId ?? ""}><option value="">—</option>{kalemler.map((k) => <option key={k.id} value={k.id}>{k.pozNo ? `${k.pozNo} · ` : ""}{k.tanim}</option>)}</Secim></Alan>
      <div className="sm:col-span-2 lg:col-span-3"><GonderButonu kucuk>{a ? "Kaydet" : "Aktivite ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}

function Gantt({ v }: { v: Veri }) {
  const bas = Math.min(v.projeBas, v.bugun) - 3, bit = Math.max(v.projeBit, Math.min(v.bugun, v.projeBit + 30)) + 4;
  const gun = bit - bas + 1;
  const genislik = Math.min(3200, Math.max(720, gun * 4));
  const x = (g: number) => ((g - bas) / gun) * 100;
  const aylar: { g: number; ad: string }[] = [];
  for (let d = new Date(Date.UTC(gunTarih(bas).getUTCFullYear(), gunTarih(bas).getUTCMonth(), 1)); d.getTime() / 86_400_000 <= bit; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    aylar.push({ g: Math.max(bas, Math.floor(d.getTime() / 86_400_000)), ad: d.toLocaleDateString("tr-TR", { month: "short", year: "2-digit", timeZone: "UTC" }) });
  }
  return (
    <div className="max-w-full overflow-x-auto" data-gantt>
      <div style={{ minWidth: genislik + 240 }} className="text-xs">
        <div className="flex border-b border-slate-200 bg-slate-50">
          <div className="sticky left-0 z-10 w-36 shrink-0 bg-slate-50 px-3 py-2 sm:w-60 font-medium text-slate-500">Aktivite</div>
          <div className="relative h-8 flex-1">
            {aylar.map((a) => <div key={a.g} className="absolute top-0 h-full border-l border-slate-200 px-1 pt-2 text-slate-500" style={{ left: `${x(a.g)}%` }}>{a.ad}</div>)}
          </div>
        </div>
        {v.satirlar.map((s) => (
          <div key={s.id} className="flex border-b border-slate-100 hover:bg-slate-50" data-gantt-satir={s.kod}>
            <div className="sticky left-0 z-10 w-36 shrink-0 truncate bg-white px-3 py-1.5 sm:w-60" style={{ paddingLeft: 12 + s.derinlik * 14 }} title={`${s.kod} ${s.ad}`}>
              <span className={clsx(s.ozet && "font-semibold")}>{s.ad}</span>
            </div>
            <div className="relative h-8 flex-1">
              {aylar.map((a) => <div key={a.g} className="absolute top-0 h-full border-l border-slate-100" style={{ left: `${x(a.g)}%` }} />)}
              <div className="absolute top-0 h-full border-l-2 border-dashed border-slate-400" style={{ left: `${x(v.bugun + 0.5)}%` }} />
              {s.ozet ? (
                <div className="absolute top-3 h-2 rounded-sm bg-slate-700" style={{ left: `${x(s.bas)}%`, width: `${Math.max(0.3, x(s.bit + 1) - x(s.bas))}%` }} title={`${s.ad}: ${tr(s.bas)} – ${tr(s.bit)} · plan ${yz(s.planYuzde)} · gerçek ${yz(s.gercekYuzde)}`}>
                  <div className="h-full rounded-sm bg-[#a87d2e]" style={{ width: `${s.gercekYuzde}%` }} />
                </div>
              ) : (
                <div className={clsx("absolute top-1.5 h-5 overflow-hidden rounded bg-[#dbe6f5] ring-1", s.kritik ? "ring-2 ring-red-600" : "ring-[#3b6fb6]")} style={{ left: `${x(s.bas)}%`, width: `${Math.max(0.3, x(s.bit + 1) - x(s.bas))}%` }}
                  title={`${s.kod} ${s.ad}\n${tr(s.bas)} – ${tr(s.bit)} (${s.sureGun} gün)\nPlan ${yz(s.planYuzde)} · Gerçek ${yz(s.gercekYuzde)}${s.kritik ? "\nKritik yol" : s.bolluk !== null ? `\nBolluk ${s.bolluk} gün` : ""}`}>
                  <div className="h-full bg-[#a87d2e]" style={{ width: `${s.gercekYuzde}%` }} />
                </div>
              )}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-4 px-3 py-2 text-slate-600">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded bg-[#dbe6f5] ring-1 ring-[#3b6fb6]" />Planlanan süre</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded bg-[#a87d2e]" />Gerçekleşen</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded ring-2 ring-red-600" />Kritik yol (gecikirse proje gecikir)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 border-l-2 border-dashed border-slate-400" />Bugün</span>
        </div>
      </div>
    </div>
  );
}

export default async function IsProgrami({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ duzenle?: string }> }) {
  const { projeId } = await params;
  const { duzenle } = await searchParams;
  const { u, proje } = await projeSayfasi(projeId);
  const plan = projeYetkisiVar(u, projeId, "kesif:yonet");
  const saha = projeYetkisiVar(u, projeId, "saha:giris");
  const [v, kalemler] = await Promise.all([
    programVerisi(projeId),
    prisma.kesifKalemi.findMany({ where: { grup: false, revizyon: { gecerliButce: true, kesif: { projeId } } }, orderBy: { siraNo: "asc" }, select: { id: true, tanim: true, pozNo: true } }),
  ]);
  const ad = new Map(v.satirlar.map((s) => [s.id, s]));
  const yapraklar = v.satirlar.filter((s) => !s.ozet);
  const fark = v.gercekYuzde - v.planYuzde;
  const duzenlenen = duzenle ? ad.get(duzenle) : undefined;
  const bugunIso = iso(v.bugun);

  return (
    <>
      <SayfaBasligi
        ust={<Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link>}
        baslik="İş Programı"
        aciklama="Aktiviteler, bağımlılıklar ve kritik yol. İlerleme girildikçe planlanan ile gerçekleşen karşılaştırılır."
        eylem={saha && yapraklar.some((s) => s.kesifKalemiId) && (
          <EylemFormu eylem={imalattanIlerleme}><input type="hidden" name="projeId" value={projeId} /><GonderButonu kucuk tur="ikincil">İmalattan ilerleme al</GonderButonu></EylemFormu>
        )}
      />

      {v.satirlar.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
          <Istatistik etiket="Planlanan (bugün)" deger={<span data-plan-yuzde={v.planYuzde.toFixed(1)}>{yz(v.planYuzde)}</span>} alt={v.tutarBazli ? "keşif tutarı ağırlıklı" : "süre ağırlıklı"} />
          <Istatistik etiket="Gerçekleşen" deger={<span data-gercek-yuzde={v.gercekYuzde.toFixed(1)}>{yz(v.gercekYuzde)}</span>} alt={`${fark >= 0 ? "+" : ""}${fark.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} puan ${fark >= 0 ? "ileride" : "geride"}`} renk={fark < -2 ? "kirmizi" : fark >= 0 ? "yesil" : undefined} />
          <Istatistik etiket="Planlanan bitiş" deger={tr(v.projeBit)} alt={`${v.projeBit - v.projeBas + 1} gün · başlangıç ${tr(v.projeBas)}`} />
          <Istatistik etiket="Kritik / geciken" deger={`${v.kritikSayisi} / ${v.gecikenSayisi}`} alt="kritik yoldaki iş / plana göre geride" renk={v.gecikenSayisi ? "kirmizi" : undefined} />
        </div>
      )}

      {v.satirlar.length === 0 ? (
        <Kart className="mb-5"><BosDurum baslik="Henüz iş programı yok" aciklama="Önce özet başlıkları (ör. Kaba inşaat), sonra altına iş kalemlerini ekleyin; ardından iş kalemleri arasında bağımlılık kurun." /></Kart>
      ) : (
        <>
          <Kart className="mb-5" baslik="İlerleme eğrisi (S-eğrisi)" aciklama="Kümülatif planlanan ve gerçekleşen ilerleme. Gerçekleşen çizgi planın altındaysa proje geride.">
            <SEgrisi noktalar={v.egri} bugun={v.bugun} />
          </Kart>
          <Kart className="mb-5" baslik="Gantt şeması" govdeSinifi="p-0 sm:p-0"><Gantt v={v} /></Kart>
        </>
      )}

      {plan && duzenlenen && (
        <div id="duzenle" className="mb-5">
          <Kart baslik={`Düzenle: ${duzenlenen.kod} ${duzenlenen.ad}`} eylem={<Link href="?" scroll={false} className="text-sm text-slate-500 hover:underline">Kapat</Link>}>
            <AktiviteFormu projeId={projeId} a={duzenlenen} ustler={v.satirlar} kalemler={kalemler} />
          </Kart>
        </div>
      )}

      <Kart className="mb-5" baslik={`Aktiviteler (${v.satirlar.length})`} govdeSinifi="p-0 sm:p-0">
        {plan && <div className="border-b border-slate-100 p-4"><Acilir ozet={<span className={butonSinifi("birincil", true)}>+ Aktivite</span>}><div className="mt-3"><AktiviteFormu projeId={projeId} ustler={v.satirlar} kalemler={kalemler} /></div></Acilir></div>}
        {v.satirlar.length > 0 && (
          <Tablo>
            <thead><tr><th>Kod</th><th>Aktivite</th><th className="text-right">Süre</th><th>Başlangıç</th><th>Bitiş</th><th>Öncüller</th><th className="text-right">Ağırlık</th><th className="text-right">Plan</th><th className="text-right">Gerçek</th><th /></tr></thead>
            <tbody className="rakam">
              {v.satirlar.map((s) => {
                const oncul = v.bag.filter((b) => b.sonrakiId === s.id);
                return (
                  <tr key={s.id} data-aktivite={s.kod} className={clsx(s.ozet && "bg-slate-50 font-medium")}>
                    <td className="whitespace-nowrap font-mono text-xs">{s.kod}</td>
                    <td className="min-w-48" style={{ paddingLeft: 12 + s.derinlik * 16 }}>
                      <div className="flex flex-wrap items-center gap-1.5">{s.ad}{!s.ozet && s.kritik && <Rozet renk="kirmizi">kritik</Rozet>}{s.gecikiyor && <Rozet renk="sari">geride</Rozet>}</div>
                      {s.kesifKalemi && <div className="text-xs font-normal text-slate-500">{s.kesifKalemi.tanim}</div>}
                    </td>
                    <td className="text-right">{s.sureGun} gün</td>
                    <td data-bas={iso(s.bas)}>{tr(s.bas)}</td>
                    <td data-bit={iso(s.bit)}>{tr(s.bit)}</td>
                    <td className="text-xs">
                      {oncul.map((b) => (
                        <span key={b.oncekiId} className="mr-1 inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5" title={BAG_TIPI[b.tip].ad}>
                          {ad.get(b.oncekiId)?.kod} {b.tip}{b.gecikmeGun ? (b.gecikmeGun > 0 ? `+${b.gecikmeGun}` : b.gecikmeGun) : ""}
                          {plan && <SilButonu eylem={bagSil} id={`${b.oncekiId}|${b.sonrakiId}`} onay="Bağımlılık kaldırılsın mı?" />}
                        </span>
                      ))}
                    </td>
                    <td className="text-right">{yz(s.agirlikPay)}</td>
                    <td className="text-right">{yz(s.planYuzde)}</td>
                    <td className="text-right" data-gercek={s.gercekYuzde.toFixed(1)}>{yz(s.gercekYuzde)}</td>
                    <td className="whitespace-nowrap text-right">
                      {plan && <Link href={`?duzenle=${s.id}#duzenle`} scroll={false} className={butonSinifi("ikincil", true)}>Düzenle</Link>}
                      {plan && !s.ozet && <SilButonu eylem={aktiviteSil} id={s.id} onay={`${s.kod} silinsin mi?`} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Tablo>
        )}
      </Kart>

      {yapraklar.length > 0 && (plan || saha) && (
        <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          {plan && (
            <Kart baslik="Bağımlılık ekle" aciklama="Öncül bitmeden (veya başlamadan) sonraki başlayamaz. Tarihler kendiliğinden kayar.">
              <EylemFormu eylem={bagEkle} className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                <Alan etiket="Önceki iş"><Secim name="oncekiId">{yapraklar.map((s) => <option key={s.id} value={s.id}>{s.kod} {s.ad}</option>)}</Secim></Alan>
                <Alan etiket="Sonraki iş"><Secim name="sonrakiId">{yapraklar.map((s) => <option key={s.id} value={s.id}>{s.kod} {s.ad}</option>)}</Secim></Alan>
                <Alan etiket="İlişki"><Secim name="tip">{Object.entries(BAG_TIPI).map(([k, t]) => <option key={k} value={k}>{k} · {t.ad}</option>)}</Secim></Alan>
                <Alan etiket="Gecikme (gün)" ipucu="Eksi değer: önceden başlar"><Girdi name="gecikmeGun" inputMode="numeric" placeholder="0" /></Alan>
                <div className="sm:col-span-2"><GonderButonu kucuk>Bağla</GonderButonu></div>
              </EylemFormu>
            </Kart>
          )}
          {saha && (
            <Kart baslik="İlerleme gir" aciklama="Aktivitenin fiziki tamamlanma yüzdesi. Aynı güne tekrar girilirse güncellenir.">
              <EylemFormu eylem={ilerlemeGir} temizle={["yuzde"]} className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                <Alan etiket="Aktivite"><Secim name="aktiviteId">{yapraklar.map((s) => <option key={s.id} value={s.id}>{s.kod} {s.ad} (şu an {yz(s.gercekYuzde)})</option>)}</Secim></Alan>
                <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugunIso} max={bugunIso} required /></Alan>
                <Alan etiket="Tamamlanma %" zorunlu><SayiGirdi name="yuzde" required placeholder="40" /></Alan>
                <Alan etiket="Not"><Girdi name="aciklama" placeholder="Örn. 2. kat perdeleri döküldü" /></Alan>
                <div className="sm:col-span-2"><GonderButonu kucuk>Kaydet</GonderButonu></div>
              </EylemFormu>
            </Kart>
          )}
        </div>
      )}
    </>
  );
}
