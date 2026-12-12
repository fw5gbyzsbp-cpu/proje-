import Link from "next/link";
import { oturumGerekli, yetkiVar } from "@/modules/yetki/guard";
import { erisilebilirProjeler } from "@/modules/proje/service";
import { lisansDurumu } from "@/modules/lisans/service";
import { kullaniciOzeti } from "@/modules/kullanici/service";
import { prisma } from "@/lib/prisma";
import { aktifOturumKosulu } from "@/modules/auth/oturum";
import { bekleyenOnaylar } from "@/modules/onay/service";
import { PROJE_DURUM, tarihTR } from "@/lib/etiket";
import { BosDurum, ButonLink, Istatistik, Kart, Rozet, SayfaBasligi, Tablo, Uyari, clsx } from "@/components/ui";
import { yoneticiPaneli } from "@/modules/panel/service";
import { bildirimler } from "@/modules/bildirim/service";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Ana Sayfa" };

export default async function AnaSayfa() {
  const u = await oturumGerekli();
  const [projeler, lisans, kullanici, aktifOturum, onaylar] = await Promise.all([
    erisilebilirProjeler(u), lisansDurumu(), kullaniciOzeti(), prisma.session.count({ where: aktifOturumKosulu() }), bekleyenOnaylar(u),
  ]);
  const yonetici = yetkiVar(u, "lisans:yonet");
  const patron = yetkiVar(u, "proje:tumunu-gor");
  const fiyat = yetkiVar(u, "fiyat:goruntule");
  const [panel, uyarilar] = await Promise.all([patron ? yoneticiPaneli(u) : null, bildirimler(u)]);
  const onemli = uyarilar.filter((b) => b.seviye !== "bilgi");

  return (
    <>
      <SayfaBasligi baslik={`Merhaba, ${u.adSoyad.split(" ")[0]}`} aciklama="Projelerinizin genel durumu" />
      {lisans.kod === "YOK" && yonetici && (
        <div className="mb-5"><Uyari tur="uyari">Sistemi kullanmaya başlamak için <Link href="/yonetim/lisans" className="font-semibold underline">lisans dosyasını yükleyin</Link>.</Uyari></div>
      )}
      {onaylar.length > 0 && (
        <Link href="/onaylarim" className="mb-5 flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3 text-sm ring-1 ring-amber-200 hover:ring-amber-400">
          <span><b>{onaylar.length}</b> belge onayınızı bekliyor</span><span className="font-medium text-amber-800">Onaylara git →</span>
        </Link>
      )}
      {panel && <YoneticiOzeti panel={panel} fiyat={fiyat} uyarilar={onemli} />}
      {!panel && onemli.length > 0 && (
        <Link href="/bildirimler" className="mb-5 flex items-center justify-between rounded-xl bg-red-50 px-4 py-3 text-sm ring-1 ring-red-200 hover:ring-red-400">
          <span><b>{onemli.length}</b> konu dikkatinizi bekliyor ({onemli[0].baslik}{onemli.length > 1 ? "…" : ""})</span><span className="font-medium text-red-800">Bildirimler →</span>
        </Link>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Aktif projeler" deger={projeler.filter((p) => p.durum === "DEVAM_EDIYOR").length} alt={`toplam ${projeler.length}`} />
        <Istatistik etiket="Kullanıcılar" deger={`${kullanici.aktif} / ${kullanici.limit}`} alt="aktif / lisans" />
        <Istatistik etiket="Açık oturumlar" deger={`${aktifOturum} / ${lisans.yuk?.maxEszamanliOturum ?? 1}`} alt="eş zamanlı" />
        <Istatistik etiket="Lisans" deger={lisans.kalanGun !== undefined ? `${Math.max(lisans.kalanGun, 0)} gün` : "—"} alt={lisans.mesaj} renk={lisans.yazilabilir ? undefined : "kirmizi"} />
      </div>
      <Kart baslik="Projelerim" eylem={yetkiVar(u, "proje:yonet") && <ButonLink href="/projeler" kucuk>Tüm projeler</ButonLink>} govdeSinifi="p-0">
        {projeler.length === 0 ? (
          <div className="p-4"><BosDurum baslik="Henüz projeniz yok" aciklama={yetkiVar(u, "proje:yonet") ? "Projeler sayfasından yeni proje oluşturun." : "Bir projeye atanmanız için yöneticinize başvurun."} /></div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {projeler.slice(0, 8).map((p) => (
              <li key={p.id}>
                <Link href={`/projeler/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{p.ad}</div>
                    <div className="truncate text-xs text-slate-500">{p.kod} · {[p.il, p.ilce].filter(Boolean).join(" / ") || "Konum yok"} · başlangıç {tarihTR(p.baslangic)}</div>
                  </div>
                  <Rozet renk={PROJE_DURUM[p.durum].renk}>{PROJE_DURUM[p.durum].ad}</Rozet>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}

type Panel = NonNullable<Awaited<ReturnType<typeof yoneticiPaneli>>>;
const RAPOR = { ONAYLANDI: { ad: "Onaylı", renk: "yesil" }, TASLAK: { ad: "Taslak", renk: "sari" }, YOK: { ad: "Yazılmadı", renk: "kirmizi" }, PAZAR: { ad: "Pazar", renk: "gri" } } as const;

function YoneticiOzeti({ panel, fiyat, uyarilar }: { panel: Panel; fiyat: boolean; uyarilar: Awaited<ReturnType<typeof bildirimler>> }) {
  const { satirlar, nakit } = panel;
  const toplamButce = satirlar.reduce((t, s) => t + s.butce.toNumber(), 0);
  const toplamGercek = satirlar.reduce((t, s) => t + s.gercek.toNumber(), 0);
  return (
    <section className="mb-8" aria-label="Yönetici özeti">
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Bugün sahada" deger={`${panel.bugunKisi} kişi`} alt={`${satirlar.length} aktif şantiye`} />
        {fiyat && <Istatistik etiket="Toplam maliyet / bütçe" deger={formatPara(toplamGercek)} alt={toplamButce ? `bütçenin %${((toplamGercek / toplamButce) * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}'i · bütçe ${formatPara(toplamButce)}` : "bütçe yok"} renk={toplamButce && toplamGercek > toplamButce ? "kirmizi" : undefined} />}
        {nakit && <Istatistik etiket="Nakit (banka + kasa)" deger={formatPara(nakit.mevcut)} alt={`30 gün sonra beklenen ${formatPara(nakit.sonra)}`} renk={nakit.sonra.lt(0) ? "kirmizi" : undefined} />}
        <Istatistik etiket="Dikkat gerektiren" deger={String(uyarilar.length)} alt={`${uyarilar.filter((u) => u.seviye === "kritik").length} kritik`} renk={uyarilar.some((u) => u.seviye === "kritik") ? "kirmizi" : undefined} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Kart baslik="Şantiyeler" aciklama="Aktif projeler · ilerleme işveren hakedişlerinden" className="lg:col-span-2" govdeSinifi="p-0 sm:p-0">
          {satirlar.length === 0 ? <div className="p-4"><BosDurum baslik="Devam eden proje yok" /></div> : (
            <Tablo>
              <thead><tr><th>Proje</th>{fiyat && <th className="text-right">Bütçe kullanımı</th>}<th className="text-right">İlerleme</th><th className="text-right">Bugün</th><th>Dünkü rapor</th></tr></thead>
              <tbody>
                {satirlar.map((s) => {
                  const oran = s.butce.gt(0) ? s.gercek.div(s.butce).mul(100).toNumber() : null;
                  return (
                    <tr key={s.id} data-panel-proje={s.kod}>
                      <td><Link href={`/projeler/${s.id}`} className="font-medium hover:underline">{s.kod}</Link><div className="max-w-56 truncate text-xs text-slate-500">{s.ad}</div></td>
                      {fiyat && (
                        <td className="text-right">
                          <div className="rakam text-sm">{formatPara(s.gercek)}</div>
                          {oran !== null && <div className="ml-auto mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100"><div className={clsx("h-full rounded-full", oran > 100 ? "bg-red-500" : oran > 85 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.min(oran, 100)}%` }} /></div>}
                          <div className="rakam text-[11px] text-slate-500">{oran !== null ? `%${oran.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} / ${formatPara(s.butce)}` : "bütçe yok"}</div>
                        </td>
                      )}
                      <td className="rakam text-right">{s.ilerleme !== null ? `%${s.ilerleme.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}` : "—"}{fiyat && s.sozlesme.gt(0) && <div className="text-[11px] text-slate-500">{formatPara(s.hakedis)}</div>}</td>
                      <td className="rakam text-right">{s.bugunKisi} kişi</td>
                      <td><Link href={`/projeler/${s.id}/gunluk-rapor`}><Rozet renk={RAPOR[s.dunRapor].renk}>{RAPOR[s.dunRapor].ad}</Rozet></Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </Tablo>
          )}
        </Kart>
        <div className="space-y-5">
          {nakit && (
            <Kart baslik="Önümüzdeki 30 gün" eylem={<ButonLink href="/finans" kucuk>Finans</ButonLink>}>
              <dl className="mb-3 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-xs text-slate-500">Beklenen giriş</dt><dd className="rakam font-semibold text-emerald-700">{formatPara(nakit.giris)}</dd></div>
                <div><dt className="text-xs text-slate-500">Beklenen çıkış</dt><dd className="rakam font-semibold text-red-700">{formatPara(nakit.cikis)}</dd></div>
              </dl>
              <ul className="space-y-1.5 text-xs">
                {nakit.kalemler.map((k, i) => (
                  <li key={i} className="flex justify-between gap-2"><span className="truncate text-slate-600">{k.tarih.toLocaleDateString("tr-TR", { timeZone: "UTC", day: "2-digit", month: "2-digit" })} · {k.aciklama}</span><span className={clsx("rakam shrink-0", k.yon === "giris" ? "text-emerald-700" : "text-red-700")}>{k.yon === "giris" ? "+" : "−"}{formatPara(k.tutar)}</span></li>
                ))}
              </ul>
            </Kart>
          )}
          <Kart baslik="Dikkat gerektirenler" eylem={<ButonLink href="/bildirimler" kucuk>Tümü</ButonLink>} govdeSinifi="p-0 sm:p-0">
            {uyarilar.length === 0 ? <div className="p-4 text-sm text-slate-500">Her şey yolunda.</div> : (
              <ul className="divide-y divide-slate-100">
                {uyarilar.slice(0, 6).map((b) => (
                  <li key={b.anahtar}><Link href={b.href} prefetch={b.href.startsWith("/raporlar/ac/") ? false : undefined} className="block px-4 py-2.5 text-sm hover:bg-slate-50"><span className={clsx("mr-2 inline-block size-2 rounded-full", b.seviye === "kritik" ? "bg-red-500" : "bg-amber-500")} />{b.baslik}{b.detay && <div className="pl-4 text-xs text-slate-500">{b.detay}</div>}</Link></li>
                ))}
              </ul>
            )}
          </Kart>
        </div>
      </div>
    </section>
  );
}
