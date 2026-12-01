import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp, CheckCircle2, Copy, GitCompare, Pencil, Plus, Trash2 } from "lucide-react";
import type { KesifKalemi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { kalemKaydet, kalemSil, kalemTasi, revizyonOlustur, revizyonOnayla } from "@/modules/kesif/actions";
import { agacKur, agaciDuzlestir, revizyonKarsilastir, toplamBilesen } from "@/modules/kesif/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, BosDurum, ButonLink, Girdi, Kart, Onay, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, clsx } from "@/components/ui";
import { BIRIM_ETIKET, BIRIMLER } from "@/lib/birim";
import { BELGE_DURUM, MALIYET_ASAMASI, tarihTR } from "@/lib/etiket";
import { formatMiktar, formatPara } from "@/lib/para";

type Arama = { rev?: string; duzenle?: string; karsilastir?: string };

export default async function KesifDetay({ params, searchParams }: { params: Promise<{ projeId: string; kesifId: string }>; searchParams: Promise<Arama> }) {
  const { projeId, kesifId } = await params;
  const q = await searchParams;
  const { u, proje } = await projeSayfasi(projeId, "kesif:goruntule");
  const kesif = await prisma.kesif.findFirst({ where: { id: kesifId, projeId }, include: { revizyonlar: { orderBy: { revizyonNo: "asc" } } } });
  if (!kesif || kesif.revizyonlar.length === 0) notFound();

  const rev = kesif.revizyonlar.find((r) => r.id === q.rev) ?? kesif.revizyonlar.at(-1)!;
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const duzenlenebilir = projeYetkisiVar(u, projeId, "kesif:yonet") && (rev.durum === "TASLAK" || rev.durum === "REDDEDILDI");
  const onaylayabilir = projeYetkisiVar(u, projeId, "kesif:onayla") && rev.durum !== "ONAYLANDI";
  const yeniRevYetki = projeYetkisiVar(u, projeId, "kesif:yonet");

  const kalemler = await prisma.kesifKalemi.findMany({ where: { revizyonId: rev.id }, orderBy: { siraNo: "asc" } });
  const agac = agacKur(kalemler);
  const duz = agaciDuzlestir(agac);
  const toplam = toplamBilesen(agac);
  const gruplar = duz.filter((n) => n.kalem.grup);
  const duzenlenen = q.duzenle ? kalemler.find((k) => k.id === q.duzenle) : undefined;

  const [kutuphaneler, pozlar] = duzenlenebilir
    ? await Promise.all([
        prisma.pozKutuphanesi.findMany({ orderBy: { ad: "asc" } }),
        prisma.poz.findMany({ where: { aktif: true }, select: { pozNo: true, tanim: true }, orderBy: { pozNo: "asc" }, take: 3000 }),
      ])
    : [[], []];

  const karsiRev = q.karsilastir ? kesif.revizyonlar.find((r) => r.id === q.karsilastir && r.id !== rev.id) : undefined;
  const karsilastirma = karsiRev
    ? revizyonKarsilastir(await prisma.kesifKalemi.findMany({ where: { revizyonId: karsiRev.id } }), kalemler).filter((s) => s.durum !== "AYNI")
    : null;
  const base = `/projeler/${projeId}/kesif/${kesifId}`;
  const sutunSayisi = fiyat ? 11 : 5;

  return (
    <>
      <SayfaBasligi
        ust={<><Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link> / <Link href={`/projeler/${projeId}/kesif`} className="hover:underline">Keşifler</Link></>}
        baslik={kesif.ad}
        aciklama={kesif.aciklama}
      />

      {/* Revizyon sekmeleri */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {kesif.revizyonlar.map((r) => (
          <Link key={r.id} href={`${base}?rev=${r.id}`}
            className={clsx("inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1", r.id === rev.id ? "bg-slate-900 text-white ring-slate-900" : "bg-white ring-slate-200 hover:ring-slate-400")}>
            Rev-{r.revizyonNo}{r.asama === "UYGULAMA" && <span className="text-[10px] opacity-70">UYG</span>}
            {r.gecerliButce && <CheckCircle2 className="size-4 text-emerald-500" aria-label="Geçerli bütçe" />}
          </Link>
        ))}
      </div>

      <Kart className="mb-5" govdeSinifi="flex flex-wrap items-center gap-3">
        <Rozet renk={BELGE_DURUM[rev.durum].renk}>{BELGE_DURUM[rev.durum].ad}</Rozet>
        <Rozet renk={MALIYET_ASAMASI[rev.asama].renk}>{MALIYET_ASAMASI[rev.asama].ad}</Rozet>
        {rev.gecerliButce && <Rozet renk="yesil">Geçerli bütçe</Rozet>}
        <span className="text-sm text-slate-600">{rev.aciklama ?? "—"} · {tarihTR(rev.createdAt)}{rev.onaylanmaTarihi && ` · onay ${tarihTR(rev.onaylanmaTarihi)}`}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {onaylayabilir && (
            <EylemFormu eylem={revizyonOnayla} onay={`Rev-${rev.revizyonNo} onaylanıp geçerli bütçe yapılsın mı? Onaydan sonra bu revizyon düzenlenemez.`}>
              <input type="hidden" name="revizyonId" value={rev.id} />
              <GonderButonu kucuk><CheckCircle2 className="size-4" /> Onayla ve bütçe yap</GonderButonu>
            </EylemFormu>
          )}
          {yeniRevYetki && (
            <EylemFormu eylem={revizyonOlustur} className="flex gap-2">
              <input type="hidden" name="kaynakRevizyonId" value={rev.id} />
              <Girdi name="aciklama" placeholder="Revizyon notu" className="!min-h-8 w-40 !py-1 text-xs" />
              <Secim name="asama" defaultValue={rev.asama} className="!min-h-8 w-36 !py-1 text-xs" aria-label="Maliyet aşaması">
                <option value="TEKLIF">Teklif maliyeti</option><option value="UYGULAMA">Uygulama bütçesi</option>
              </Secim>
              <GonderButonu tur="ikincil" kucuk><Copy className="size-3.5" /> Bu revizyondan yeni revizyon</GonderButonu>
            </EylemFormu>
          )}
          {kesif.revizyonlar.length > 1 && (
            <form className="flex gap-2" action={base}>
              <input type="hidden" name="rev" value={rev.id} />
              <Secim name="karsilastir" defaultValue={karsiRev?.id ?? ""} className="!min-h-8 w-28 !py-1 text-xs">
                {kesif.revizyonlar.filter((r) => r.id !== rev.id).map((r) => <option key={r.id} value={r.id}>Rev-{r.revizyonNo}</option>)}
              </Secim>
              <button className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs ring-1 ring-slate-300 hover:bg-slate-50"><GitCompare className="size-3.5" /> Karşılaştır</button>
            </form>
          )}
        </div>
      </Kart>

      {karsilastirma && karsiRev && (
        <Kart className="mb-5" baslik={`Rev-${karsiRev.revizyonNo} → Rev-${rev.revizyonNo} farkları`} eylem={<ButonLink href={`${base}?rev=${rev.id}`} kucuk tur="hayalet">Kapat</ButonLink>} govdeSinifi="p-0 sm:p-0">
          {karsilastirma.length === 0 ? <p className="p-4 text-sm text-slate-500">Fark yok.</p> : (
            <Tablo>
              <thead><tr><th>Durum</th><th>Poz</th><th>Tanım</th><th className="text-right">Eski miktar</th><th className="text-right">Yeni miktar</th>{fiyat && <><th className="text-right">Eski tutar</th><th className="text-right">Yeni tutar</th><th className="text-right">Fark</th></>}</tr></thead>
              <tbody className="rakam">
                {karsilastirma.map((s, i) => (
                  <tr key={i}>
                    <td><Rozet renk={s.durum === "YENI" ? "yesil" : s.durum === "SILINDI" ? "kirmizi" : "sari"}>{s.durum === "YENI" ? "Yeni" : s.durum === "SILINDI" ? "Silindi" : "Değişti"}</Rozet></td>
                    <td className="font-mono text-xs">{s.pozNo ?? "—"}</td><td>{s.tanim}</td>
                    <td className="text-right">{s.eskiMiktar ? formatMiktar(s.eskiMiktar) : "—"}</td>
                    <td className="text-right">{s.yeniMiktar ? formatMiktar(s.yeniMiktar) : "—"}</td>
                    {fiyat && <><td className="text-right">{formatPara(s.eskiTutar)}</td><td className="text-right">{formatPara(s.yeniTutar)}</td>
                      <td className={clsx("text-right font-medium", s.fark.isNeg() ? "text-emerald-700" : "text-red-600")}>{s.fark.isPos() ? "+" : ""}{formatPara(s.fark)}</td></>}
                  </tr>
                ))}
              </tbody>
              {fiyat && <tfoot className="rakam"><tr><td colSpan={7}>Toplam fark</td><td className="text-right">{formatPara(karsilastirma.reduce((t, s) => t.add(s.fark), toplam.toplam.sub(toplam.toplam)))}</td></tr></tfoot>}
            </Tablo>
          )}
        </Kart>
      )}

      {!duzenlenebilir && rev.durum === "ONAYLANDI" && yeniRevYetki && (
        <div className="mb-4"><Uyari>Bu revizyon onaylı ve kilitli. Değişiklik için &quot;Bu revizyondan yeni revizyon&quot; oluşturun.</Uyari></div>
      )}

      {duzenlenebilir && (
        <Kart className="mb-5" baslik={duzenlenen ? `Kalemi düzenle: ${duzenlenen.tanim}` : "Kalem ekle"} eylem={duzenlenen && <ButonLink href={`${base}?rev=${rev.id}`} kucuk tur="hayalet">Vazgeç</ButonLink>}>
          <KalemFormu key={duzenlenen?.id ?? "yeni"} revizyonId={rev.id} kalem={duzenlenen} gruplar={gruplar.map((g) => ({ id: g.kalem.id, ad: `${g.numara} ${g.kalem.tanim}` }))} kutuphaneler={kutuphaneler} />
          <datalist id="pozlar">{pozlar.map((p) => <option key={p.pozNo} value={p.pozNo}>{p.tanim}</option>)}</datalist>
        </Kart>
      )}

      <Kart govdeSinifi="p-0 sm:p-0" baslik={`Rev-${rev.revizyonNo} kalemleri`} aciklama={`${kalemler.filter((k) => !k.grup).length} kalem${fiyat ? " · tutarlar KDV hariç" : ""}`}>
        {duz.length === 0 ? (
          <div className="p-4"><BosDurum baslik="Kalem yok" aciklama={duzenlenebilir ? "Yukarıdaki formdan grup başlığı veya kalem ekleyin." : undefined} /></div>
        ) : (
          <Tablo>
            <thead>
              <tr>
                <th>No</th><th>Poz No</th><th className="min-w-56">Tanım</th><th>Birim</th><th className="text-right">Miktar</th>
                {fiyat && <><th className="text-right">Birim Fiyat</th><th className="text-right">Tutar</th><th className="text-right hidden xl:table-cell">Malzeme</th><th className="text-right hidden xl:table-cell">İşçilik</th><th className="text-right hidden xl:table-cell">Taşeron</th><th className="text-right hidden xl:table-cell">Makine</th></>}
                {duzenlenebilir && <th />}
              </tr>
            </thead>
            <tbody className="rakam">
              {duz.map((n) => {
                const k = n.kalem;
                return (
                  <tr key={k.id} className={clsx(k.grup && "bg-slate-50 font-semibold", k.id === q.duzenle && "bg-marka-50")}>
                    <td className="whitespace-nowrap text-xs text-slate-500">{n.numara}</td>
                    <td className="whitespace-nowrap font-mono text-xs">{k.pozNo ?? ""}</td>
                    <td style={{ paddingLeft: `${0.75 + n.derinlik * 1.25}rem` }}>{k.tanim}</td>
                    <td>{k.grup ? "" : BIRIM_ETIKET[k.birim]}</td>
                    <td className="text-right">{k.grup ? "" : formatMiktar(k.miktar)}</td>
                    {fiyat && (
                      <>
                        <td className="text-right">{k.grup ? "" : formatPara(k.birimFiyat)}</td>
                        <td className="text-right">{formatPara(n.bilesen.toplam)}</td>
                        <td className="hidden text-right text-slate-600 xl:table-cell">{formatPara(n.bilesen.malzeme)}</td>
                        <td className="hidden text-right text-slate-600 xl:table-cell">{formatPara(n.bilesen.iscilik)}</td>
                        <td className="hidden text-right text-slate-600 xl:table-cell">{formatPara(n.bilesen.taseron)}</td>
                        <td className="hidden text-right text-slate-600 xl:table-cell">{formatPara(n.bilesen.makine)}</td>
                      </>
                    )}
                    {duzenlenebilir && (
                      <td className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <SatirButonu eylem={kalemTasi} id={k.id} ek={{ yon: "yukari" }} baslik="Yukarı"><ArrowUp className="size-3.5" /></SatirButonu>
                          <SatirButonu eylem={kalemTasi} id={k.id} ek={{ yon: "asagi" }} baslik="Aşağı"><ArrowDown className="size-3.5" /></SatirButonu>
                          <Link href={`${base}?rev=${rev.id}&duzenle=${k.id}`} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Düzenle"><Pencil className="size-3.5" /></Link>
                          <SatirButonu eylem={kalemSil} id={k.id} baslik="Sil" onay={`"${k.tanim}" silinsin mi?`}><Trash2 className="size-3.5 text-red-600" /></SatirButonu>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            {fiyat && (
              <tfoot className="rakam">
                <tr>
                  <td colSpan={6}>Genel Toplam</td>
                  <td className="text-right">{formatPara(toplam.toplam)}</td>
                  <td className="hidden text-right xl:table-cell">{formatPara(toplam.malzeme)}</td>
                  <td className="hidden text-right xl:table-cell">{formatPara(toplam.iscilik)}</td>
                  <td className="hidden text-right xl:table-cell">{formatPara(toplam.taseron)}</td>
                  <td className="hidden text-right xl:table-cell">{formatPara(toplam.makine)}</td>
                  {duzenlenebilir && <td />}
                </tr>
                {!toplam.kirilimsiz.isZero() && (
                  <tr className="text-xs font-normal text-slate-500"><td colSpan={sutunSayisi}>Bileşen kırılımı girilmemiş kalemlerin tutarı: {formatPara(toplam.kirilimsiz)}</td></tr>
                )}
              </tfoot>
            )}
          </Tablo>
        )}
      </Kart>
    </>
  );
}

function SatirButonu({ eylem, id, ek, baslik, onay, children }: { eylem: typeof kalemSil; id: string; ek?: Record<string, string>; baslik: string; onay?: string; children: React.ReactNode }) {
  return (
    <EylemFormu eylem={eylem} onay={onay} mesajGizle>
      <input type="hidden" name="id" value={id} />
      {ek && Object.entries(ek).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title={baslik} aria-label={baslik}>{children}</button>
    </EylemFormu>
  );
}

function KalemFormu({ revizyonId, kalem, gruplar, kutuphaneler }: { revizyonId: string; kalem?: KesifKalemi; gruplar: { id: string; ad: string }[]; kutuphaneler: { id: string; ad: string }[] }) {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const sifirsa = (v: unknown) => (s(v) === "0" ? "" : s(v));
  return (
    <EylemFormu eylem={kalemKaydet} sifirla={!kalem} className="space-y-3">
      <input type="hidden" name="revizyonId" value={revizyonId} />
      {kalem && <input type="hidden" name="id" value={kalem.id} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Alan etiket="Üst grup" className="lg:col-span-2">
          <Secim name="parentId" defaultValue={s(kalem?.parentId)}>
            <option value="">— En üst seviye —</option>
            {gruplar.filter((g) => g.id !== kalem?.id).map((g) => <option key={g.id} value={g.id}>{g.ad}</option>)}
          </Secim>
        </Alan>
        <div className="flex items-end lg:col-span-4"><Onay name="grup" etiket="Bu satır bir grup başlığı (ör. Kaba İnşaat, Betonarme)" defaultChecked={kalem?.grup} /></div>
        {kutuphaneler.length > 0 && (
          <Alan etiket="Poz kütüphanesi" className="lg:col-span-2">
            <Secim name="kutuphaneId"><option value="">Tümü</option>{kutuphaneler.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}</Secim>
          </Alan>
        )}
        <Alan etiket="Poz No" ipucu="Seçince tanım, birim ve fiyat pozdan gelir">
          <Girdi name="pozNo" list="pozlar" defaultValue={s(kalem?.pozNo)} placeholder="15.150.1005" autoComplete="off" />
        </Alan>
        <Alan etiket="Tanım" className="sm:col-span-2 lg:col-span-3"><Girdi name="tanim" defaultValue={s(kalem?.tanim)} placeholder="Poz seçilmezse zorunlu" /></Alan>
        <Alan etiket="Birim">
          <Secim name="birim" defaultValue={kalem && !kalem.grup ? kalem.birim : ""}>
            <option value="">—</option>{BIRIMLER.map((b) => <option key={b} value={b}>{BIRIM_ETIKET[b]}</option>)}
          </Secim>
        </Alan>
        <Alan etiket="Miktar"><SayiGirdi name="miktar" defaultValue={kalem && !kalem.grup ? s(kalem.miktar) : ""} placeholder="0" /></Alan>
        <Alan etiket="Birim fiyat" ipucu="Bileşen girilirse otomatik toplanır"><SayiGirdi name="birimFiyat" defaultValue={sifirsa(kalem?.birimFiyat)} placeholder="Pozdan" /></Alan>
        <Alan etiket="Malzeme"><SayiGirdi name="malzemeBirimFiyat" defaultValue={sifirsa(kalem?.malzemeBirimFiyat)} /></Alan>
        <Alan etiket="İşçilik"><SayiGirdi name="iscilikBirimFiyat" defaultValue={sifirsa(kalem?.iscilikBirimFiyat)} /></Alan>
        <Alan etiket="Taşeron"><SayiGirdi name="taseronBirimFiyat" defaultValue={sifirsa(kalem?.taseronBirimFiyat)} /></Alan>
        <Alan etiket="Makine-Ekipman"><SayiGirdi name="makineBirimFiyat" defaultValue={sifirsa(kalem?.makineBirimFiyat)} /></Alan>
      </div>
      <GonderButonu>{kalem ? "Kaydet" : <><Plus className="size-4" /> Ekle</>}</GonderButonu>
    </EylemFormu>
  );
}
