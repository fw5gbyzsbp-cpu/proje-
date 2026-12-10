import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import { mutabakatGeriAl, mutabakatOlustur, mutabakatOnayla, mutabakatSil, mutabakatYenile, normKaydet, normSil } from "@/modules/mutabakat/actions";
import { mutabakatHesapla } from "@/modules/mutabakat/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Alan, BosDurum, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari } from "@/components/ui";
import { BIRIM_ETIKET } from "@/lib/birim";
import { BELGE_DURUM, tarihTR } from "@/lib/etiket";
import { d, formatMiktar, formatPara } from "@/lib/para";

export const metadata = { title: "Malzeme mutabakatı" };

type Satir = { malzemeId: string; verilen: { toString(): string }; iade: { toString(): string }; teorikTuketim: { toString(): string }; izinliFire: { toString(): string }; fazlaKullanim: { toString(): string }; birimFiyat: { toString(): string }; kesintiTutari: { toString(): string } };

function SatirTablosu({ satirlar, malzeme, fiyat }: { satirlar: Satir[]; malzeme: Map<string, { ad: string; kod: string; birim: keyof typeof BIRIM_ETIKET }>; fiyat: boolean }) {
  const toplam = satirlar.reduce((t, s) => t.add(d(s.kesintiTutari)), d(0));
  return (
    <Tablo>
      <thead><tr><th>Malzeme</th><th className="text-right">Verilen</th><th className="text-right">İade</th><th className="text-right">Teorik tüketim</th><th className="text-right">İzinli fire</th><th className="text-right">Fazla (+) / tasarruf (−)</th>{fiyat && <><th className="text-right">Birim fiyat</th><th className="text-right">Kesinti</th></>}</tr></thead>
      <tbody className="rakam">
        {satirlar.map((s) => {
          const m = malzeme.get(s.malzemeId);
          const b = m ? BIRIM_ETIKET[m.birim] : "";
          const fazla = d(s.fazlaKullanim);
          return (
            <tr key={s.malzemeId} data-mutabakat={m?.kod}>
              <td><div className="font-medium">{m?.ad}</div><div className="text-xs text-slate-500">{m?.kod}</div></td>
              <td className="text-right">{formatMiktar(s.verilen)} {b}</td>
              <td className="text-right">{d(s.iade).isZero() ? "—" : `${formatMiktar(s.iade)} ${b}`}</td>
              <td className="text-right">{d(s.teorikTuketim).isZero() ? <span className="text-amber-700">norm yok</span> : `${formatMiktar(s.teorikTuketim)} ${b}`}</td>
              <td className="text-right">{formatMiktar(s.izinliFire)} {b}</td>
              <td className="text-right" data-fazla={fazla.toString()}><span className={fazla.gt(0) ? "font-semibold text-red-700" : "text-emerald-700"}>{fazla.gt(0) ? "+" : ""}{formatMiktar(fazla)} {b}</span></td>
              {fiyat && <><td className="text-right">{formatPara(s.birimFiyat)}</td><td className="text-right font-medium" data-kesinti={d(s.kesintiTutari).toString()}>{d(s.kesintiTutari).isZero() ? "—" : formatPara(s.kesintiTutari)}</td></>}
            </tr>
          );
        })}
      </tbody>
      {fiyat && <tfoot><tr><td colSpan={7} className="text-right">Kesinti toplamı</td><td className="text-right">{formatPara(toplam)}</td></tr></tfoot>}
    </Tablo>
  );
}

export default async function MutabakatSayfasi({ params }: { params: Promise<{ sozlesmeId: string }> }) {
  const { sozlesmeId } = await params;
  const u = await oturumGerekli();
  const s = await prisma.sozlesme.findFirst({
    where: { id: sozlesmeId, deletedAt: null },
    include: {
      proje: { select: { id: true, ad: true } }, cari: { select: { unvan: true } },
      kalemler: { orderBy: { siraNo: "asc" }, include: { sarfiyatNormlari: { include: { malzeme: true } } } },
      hakedisler: { orderBy: { no: "asc" }, select: { id: true, no: true, durum: true } },
    },
  });
  if (!s || s.tip !== "TASERON" || !projeYetkisiVar(u, s.projeId, "sozlesme:goruntule")) notFound();
  const pid = s.projeId;
  const yonet = projeYetkisiVar(u, pid, "sozlesme:yonet");
  const hazirla = projeYetkisiVar(u, pid, "hakedis:hazirla");
  const fiyat = projeYetkisiVar(u, pid, "fiyat:goruntule");
  const bugun = new Date();
  const bugunStr = bugun.toISOString().slice(0, 10);

  const [mutabakatlar, guncel, malzemeler] = await Promise.all([
    prisma.malzemeMutabakati.findMany({ where: { sozlesmeId: s.id }, include: { kalemler: true, hakedis: { select: { id: true, no: true, durum: true } } }, orderBy: { donemBit: "desc" } }),
    mutabakatHesapla(prisma, s.id, bugun),
    prisma.malzeme.findMany({ where: { aktif: true }, orderBy: { ad: "asc" }, select: { id: true, ad: true, kod: true, birim: true } }),
  ]);
  const ilgiliIdler = new Set([...guncel.map((x) => x.malzemeId), ...mutabakatlar.flatMap((m) => m.kalemler.map((k) => k.malzemeId))]);
  const ekMalzeme = ilgiliIdler.size ? await prisma.malzeme.findMany({ where: { id: { in: [...ilgiliIdler] } }, select: { id: true, ad: true, kod: true, birim: true } }) : [];
  const malzeme = new Map([...malzemeler, ...ekMalzeme].map((m) => [m.id, m]));
  const normlar = s.kalemler.flatMap((k) => k.sarfiyatNormlari.map((n) => ({ ...n, kalem: k })));
  const acikHakedisler = s.hakedisler.filter((h) => ["TASLAK", "REDDEDILDI"].includes(h.durum));
  const taslakVar = mutabakatlar.some((m) => m.durum === "TASLAK");
  const guncelKesinti = guncel.reduce((t, x) => t.add(x.kesintiTutari), d(0));
  const toplamKesilen = mutabakatlar.filter((m) => m.durum === "ONAYLANDI").flatMap((m) => m.kalemler).reduce((t, k) => t.add(k.kesintiTutari), d(0));
  const sonOnayli = mutabakatlar.find((m) => m.durum === "ONAYLANDI");

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/sozlesmeler" className="hover:underline">Sözleşmeler</Link> / <Link href={`/sozlesmeler/${s.id}`} className="hover:underline">{s.no}</Link></>}
        baslik="Malzeme Mutabakatı"
        aciklama={<>{s.cari.unvan} · {s.proje.ad}. Taşerona verilen malzeme, yaptığı işin gerektirdiği miktarla karşılaştırılır; izinli fireyi aşan kısım hakedişinden kesilir.</>}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <Istatistik etiket="Sarfiyat normu" deger={normlar.length} alt="kalem × malzeme" />
        <Istatistik etiket="Verilen malzeme çeşidi" deger={guncel.filter((x) => d(x.verilen).gt(0)).length} alt="bugüne kadar" />
        {fiyat && <Istatistik etiket="Bugün yapılsa kesinti" deger={formatPara(guncelKesinti)} renk={guncelKesinti.gt(0) ? "kirmizi" : undefined} alt="önceki kesintiler düşülmüş" />}
        {fiyat && <Istatistik etiket="Şimdiye kadar kesilen" deger={formatPara(toplamKesilen)} alt={`${mutabakatlar.filter((m) => m.durum === "ONAYLANDI").length} onaylı mutabakat`} />}
      </div>

      <Kart className="mb-5" baslik="Sarfiyat normları" aciklama="Sözleşme kaleminin bir birimi için ne kadar malzeme gerektiği. Örn. 1 m² duvar = 12,5 adet bims, %3 fire.">
        {normlar.length > 0 ? (
          <Tablo className="mb-4">
            <thead><tr><th>Sözleşme kalemi</th><th>Malzeme</th><th className="text-right">Birim başına</th><th className="text-right">Fire</th><th /></tr></thead>
            <tbody className="rakam">
              {normlar.map((n) => (
                <tr key={n.id} data-norm={n.malzeme.kod}>
                  <td>{n.kalem.siraNo}. {n.kalem.tanim} <span className="text-xs text-slate-500">({BIRIM_ETIKET[n.kalem.birim]})</span></td>
                  <td>{n.malzeme.ad}</td>
                  <td className="text-right">{formatMiktar(n.birimBasinaMiktar)} {BIRIM_ETIKET[n.malzeme.birim]} / {BIRIM_ETIKET[n.kalem.birim]}</td>
                  <td className="text-right">%{formatMiktar(n.fireOrani)}</td>
                  <td className="text-right">{yonet && <SilButonu eylem={normSil} id={n.id} onay="Norm silinsin mi?" />}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        ) : <div className="mb-4"><Uyari tur="uyari">Henüz norm yok. Norm olmadan teorik tüketim sıfır sayılır ve verilen malzemenin tamamı fazla görünür.</Uyari></div>}
        {yonet && s.kalemler.length > 0 && (
          <EylemFormu eylem={normKaydet} temizle={["birimBasinaMiktar"]} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end [&>*]:min-w-0">
            <Alan etiket="Sözleşme kalemi" zorunlu><Secim name="sozlesmeKalemiId" required>{s.kalemler.map((k) => <option key={k.id} value={k.id}>{k.siraNo}. {k.tanim} ({BIRIM_ETIKET[k.birim]})</option>)}</Secim></Alan>
            <Alan etiket="Malzeme" zorunlu><Secim name="malzemeId" required>{malzemeler.map((m) => <option key={m.id} value={m.id}>{m.ad} ({BIRIM_ETIKET[m.birim]})</option>)}</Secim></Alan>
            <Alan etiket="Birim başına miktar" zorunlu><SayiGirdi name="birimBasinaMiktar" required placeholder="12,5" /></Alan>
            <Alan etiket="İzinli fire %"><SayiGirdi name="fireOrani" defaultValue="3" /></Alan>
            <GonderButonu>Normu kaydet</GonderButonu>
          </EylemFormu>
        )}
      </Kart>

      <Kart className="mb-5" baslik="Güncel durum (bugün itibarıyla)" aciklama="Depodan bu taşerona yapılan çıkışlar ve yeşil defter metrajıyla canlı hesap. Kayıt değildir; mutabakat açınca dondurulur." govdeSinifi="p-0 sm:p-0">
        {guncel.length ? <SatirTablosu satirlar={guncel} malzeme={malzeme} fiyat={fiyat} /> : <div className="p-4"><BosDurum baslik="Bu taşerona depodan malzeme verilmemiş" aciklama="Depo → Kullanım / iade ekranında 'Teslim alan taşeron' seçilerek yapılan çıkışlar burada görünür." /></div>}
      </Kart>

      <Kart baslik={`Mutabakatlar (${mutabakatlar.length})`} aciklama="Her mutabakat sözleşme başından dönem sonuna kadar kümülatiftir; daha önce kesilen tutar düşülür.">
        {hazirla && s.durum === "ONAYLANDI" && !taslakVar && (
          <EylemFormu eylem={mutabakatOlustur} className="mb-4 flex flex-wrap items-end gap-3">
            <input type="hidden" name="sozlesmeId" value={s.id} />
            <Alan etiket="Dönem sonu"><Girdi type="date" name="donemBit" defaultValue={bugunStr} min={sonOnayli ? new Date(sonOnayli.donemBit.getTime() + 86_400_000).toISOString().slice(0, 10) : undefined} required /></Alan>
            <Alan etiket="Açıklama"><Girdi name="aciklama" placeholder="Örn. 2. hakediş mutabakatı" /></Alan>
            <GonderButonu>Mutabakat hazırla</GonderButonu>
          </EylemFormu>
        )}
        {mutabakatlar.length === 0 && <BosDurum baslik="Henüz mutabakat yok" />}
        <div className="space-y-4">
          {mutabakatlar.map((m) => {
            const kesinti = m.kalemler.reduce((t, k) => t.add(k.kesintiTutari), d(0));
            return (
              <div key={m.id} className="rounded-lg ring-1 ring-slate-200" data-mutabakat-id={m.id}>
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
                  <span className="font-medium">{tarihTR(m.donemBas)} – {tarihTR(m.donemBit)}</span>
                  <Rozet renk={BELGE_DURUM[m.durum].renk}>{BELGE_DURUM[m.durum].ad}</Rozet>
                  {m.hakedis && <Link href={`/sozlesmeler/${s.id}/hakedis/${m.hakedis.id}`} className="text-sm text-marka-700 hover:underline">{m.hakedis.no}. hakedişe kesildi</Link>}
                  {m.aciklama && <span className="text-sm text-slate-500">· {m.aciklama}</span>}
                  {fiyat && <span className="ml-auto text-sm font-semibold">Kesinti: {formatPara(kesinti)}</span>}
                </div>
                {m.kalemler.length ? <SatirTablosu satirlar={m.kalemler} malzeme={malzeme} fiyat={fiyat} /> : <p className="px-4 py-3 text-sm text-slate-500">Bu dönemde verilen malzeme veya norm yok.</p>}
                {hazirla && (
                  <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 px-4 py-3">
                    {m.durum === "TASLAK" && (
                      <>
                        <EylemFormu eylem={mutabakatOnayla} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="id" value={m.id} />
                          <Alan etiket="Kesileceği hakediş">
                            <Secim name="hakedisId"><option value="">{kesinti.gt(0) ? "— seçin —" : "— (kesinti yok)"}</option>{acikHakedisler.map((h) => <option key={h.id} value={h.id}>{h.no}. hakediş (taslak)</option>)}</Secim>
                          </Alan>
                          <GonderButonu kucuk>Onayla</GonderButonu>
                        </EylemFormu>
                        <EylemFormu eylem={mutabakatYenile}><input type="hidden" name="id" value={m.id} /><GonderButonu kucuk tur="ikincil">Yeniden hesapla</GonderButonu></EylemFormu>
                        <SilButonu eylem={mutabakatSil} id={m.id} onay="Taslak mutabakat silinsin mi?" />
                        {kesinti.gt(0) && acikHakedisler.length === 0 && <span className="text-xs text-amber-700">Kesinti için önce sözleşme sayfasından yeni hakediş açın.</span>}
                      </>
                    )}
                    {m.durum === "ONAYLANDI" && m.id === mutabakatlar[0].id && (!m.hakedis || ["TASLAK", "REDDEDILDI"].includes(m.hakedis.durum)) && (
                      <EylemFormu eylem={mutabakatGeriAl} onay="Onay geri alınsın mı? Hakedişteki kesinti kalkar."><input type="hidden" name="id" value={m.id} /><GonderButonu kucuk tur="ikincil">Onayı geri al</GonderButonu></EylemFormu>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Kart>
      {!hazirla && !yonet && <p className="mt-4 text-xs text-slate-500">Görüntüleme yetkiniz var; değişiklik için hakediş hazırlama yetkisi gerekir.</p>}
    </>
  );
}
