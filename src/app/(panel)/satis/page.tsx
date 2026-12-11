import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { projeYetkisiVar, sayfaYetkisi } from "@/modules/yetki/guard";
import { bolumKaydet, bolumTopluOlustur } from "@/modules/satis/actions";
import { BOLUM_DURUM, BOLUM_TIPI, satisDurumlari, satisProjeleri } from "@/modules/satis/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, butonSinifi, clsx } from "@/components/ui";
import { d, formatPara } from "@/lib/para";
import { SatisSekmeleri, m2 } from "./ortak";

export const metadata = { title: "Satış" };

export default async function SatisTablosu({ searchParams }: { searchParams: Promise<{ proje?: string; durum?: string }> }) {
  const u = await sayfaYetkisi("satis:goruntule");
  const q = await searchParams;
  const projeler = await satisProjeleri(u);
  if (!projeler.length) return <><SayfaBasligi baslik="Satış" /><BosDurum baslik="Satış yetkiniz olan proje yok" /></>;
  const sayilar = await prisma.bagimsizBolum.groupBy({ by: ["projeId"], where: { projeId: { in: projeler.map((p) => p.id) } }, _count: true });
  const proje = projeler.find((p) => p.id === q.proje) ?? projeler.find((p) => sayilar.some((s) => s.projeId === p.id)) ?? projeler[0];
  const yonet = projeYetkisiVar(u, proje.id, "satis:yonet");
  const fiyat = projeYetkisiVar(u, proje.id, "fiyat:goruntule") || yonet;

  const bolumler = await prisma.bagimsizBolum.findMany({
    where: { projeId: proje.id }, orderBy: [{ blok: "asc" }, { katSira: "desc" }, { no: "asc" }],
    include: { satislar: { where: { durum: { not: "IPTAL" } }, include: { cari: { select: { unvan: true } } } } },
  });
  const aktifSatislar = bolumler.flatMap((b) => b.satislar);
  const durumlar = await satisDurumlari(aktifSatislar.map((s) => s.id));
  const say = (dr: string) => bolumler.filter((b) => b.durum === dr).length;
  const satilan = aktifSatislar.filter((s) => s.durum === "SATILDI");
  const satisToplam = satilan.reduce((t, s) => t.add(s.toplamTutar), d(0));
  const tahsil = aktifSatislar.reduce((t, s) => t.add(durumlar.get(s.id)!.tahsil), d(0));
  const geciken = aktifSatislar.reduce((t, s) => t.add(durumlar.get(s.id)!.geciken), d(0));
  const stokDeger = bolumler.filter((b) => b.durum === "SATISTA").reduce((t, b) => t.add(b.listeFiyati), d(0));
  const satilabilir = bolumler.filter((b) => b.durum !== "ARSA_SAHIBI" && b.durum !== "SATIS_DISI").length;
  const bloklar = [...new Set(bolumler.map((b) => b.blok ?? ""))];
  const liste = q.durum ? bolumler.filter((b) => b.durum === q.durum) : bolumler;

  return (
    <>
      <SayfaBasligi baslik="Satış" aciklama="Bağımsız bölümler, rezervasyon ve satışlar. Bir bölüme tıklayarak satış veya rezervasyon yapın." />
      <SatisSekmeleri aktif="/satis" proje={proje.id} />
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <Alan etiket="Proje"><Secim name="proje" defaultValue={proje.id} className="w-auto">{projeler.map((p) => <option key={p.id} value={p.id}>{p.kod} · {p.ad}</option>)}</Secim></Alan>
        <button className={butonSinifi("ikincil")}>Göster</button>
      </form>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <Istatistik etiket="Satılan" deger={<span data-satilan={satilan.length}>{satilan.length} / {satilabilir}</span>} alt={`${say("REZERVE")} rezerve · ${say("SATISTA")} satışta`} />
        {fiyat && <Istatistik etiket="Satış tutarı (KDV dahil)" deger={formatPara(satisToplam)} alt={`Satıştaki stok ${formatPara(stokDeger)}`} />}
        {fiyat && <Istatistik etiket="Tahsil edilen" deger={formatPara(tahsil)} alt={`Kalan alacak ${formatPara(aktifSatislar.reduce((t, s) => t.add(durumlar.get(s.id)!.kalan), d(0)))}`} />}
        {fiyat && <Istatistik etiket="Geciken alacak" deger={<span data-geciken={geciken.toString()}>{formatPara(geciken)}</span>} renk={geciken.gt(0) ? "kirmizi" : undefined} alt={geciken.gt(0) ? <Link href={`/satis/alacaklar?proje=${proje.id}`} className="underline">Alacak listesi</Link> : "gecikme yok"} />}
      </div>

      {bolumler.length === 0 ? (
        <Kart className="mb-5"><BosDurum baslik="Bu projede bağımsız bölüm tanımlı değil" aciklama="Aşağıdan 'Toplu oluştur' ile blok ve katları bir seferde girebilirsiniz." /></Kart>
      ) : (
        <Kart className="mb-5" baslik="Kat planı" aciklama="Her kutu bir bağımsız bölüm. Renk durumunu gösterir.">
          <div className="mb-4 flex flex-wrap gap-2 text-xs">
            {Object.entries(BOLUM_DURUM).map(([k, v]) => (
              <Link key={k} href={`?proje=${proje.id}${q.durum === k ? "" : `&durum=${k}`}`} className={clsx("inline-flex items-center gap-1.5 rounded-md px-2 py-1 ring-1", v.hucre, q.durum === k && "ring-2")}>
                {v.ad} <span className="font-semibold">{say(k)}</span>
              </Link>
            ))}
          </div>
          <div className="space-y-5">
            {bloklar.map((blok) => {
              const bb = bolumler.filter((b) => (b.blok ?? "") === blok);
              const katlar = [...new Set(bb.map((b) => b.katSira))].sort((a, b) => b - a);
              return (
                <div key={blok} className="max-w-full overflow-x-auto">
                  {blok && <div className="mb-2 text-sm font-semibold">{blok} Blok</div>}
                  <div className="space-y-1.5">
                    {katlar.map((k) => {
                      const kb = bb.filter((b) => b.katSira === k);
                      return (
                        <div key={k} className="flex items-stretch gap-1.5">
                          <div className="flex w-20 shrink-0 items-center text-xs text-slate-500">{kb[0].kat}{/^\d+$/.test(kb[0].kat) ? ". kat" : ""}</div>
                          {kb.map((b) => {
                            const s = b.satislar[0];
                            return (
                              <Link key={b.id} href={s ? `/satis/${s.id}` : `/satis/bolum/${b.id}`} data-bolum={b.kod} data-durum={b.durum}
                                className={clsx("min-w-24 rounded-md px-2 py-1.5 text-xs ring-1 hover:ring-2", BOLUM_DURUM[b.durum].hucre)}
                                title={`${b.kod} · ${BOLUM_TIPI[b.tip]} ${b.odaSayisi ?? ""} · ${m2(b.brutM2)}${s ? ` · ${s.cari.unvan}` : ""}`}>
                                <div className="font-semibold">{b.no}</div>
                                <div className="truncate opacity-80">{b.tip === "DAIRE" ? b.odaSayisi ?? "Daire" : BOLUM_TIPI[b.tip]}</div>
                                <div className="truncate opacity-80">{s ? s.cari.unvan.split(" ")[0] : fiyat && b.durum === "SATISTA" ? formatPara(b.listeFiyati).replace(",00", "") : BOLUM_DURUM[b.durum].ad}</div>
                              </Link>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Kart>
      )}

      {liste.length > 0 && (
        <Kart className="mb-5" baslik={`Bölüm listesi (${liste.length}${q.durum ? ` · ${BOLUM_DURUM[q.durum as keyof typeof BOLUM_DURUM]?.ad}` : ""})`} govdeSinifi="p-0 sm:p-0">
          <Tablo>
            <thead><tr><th>Bölüm</th><th>Kat</th><th>Tip</th><th className="text-right">Brüt</th>{fiyat && <th className="text-right">Liste fiyatı</th>}<th>Durum</th><th>Alıcı</th>{fiyat && <><th className="text-right">Satış (KDV dahil)</th><th className="text-right">Kalan</th></>}</tr></thead>
            <tbody className="rakam">
              {liste.map((b) => {
                const s = b.satislar[0];
                const dr = s ? durumlar.get(s.id)! : null;
                return (
                  <tr key={b.id} data-satir={b.kod}>
                    <td><Link href={s ? `/satis/${s.id}` : `/satis/bolum/${b.id}`} className="font-medium text-marka-700 hover:underline">{b.kod}</Link></td>
                    <td>{b.kat}</td>
                    <td>{BOLUM_TIPI[b.tip]} {b.odaSayisi}</td>
                    <td className="text-right">{m2(b.brutM2)}</td>
                    {fiyat && <td className="text-right">{formatPara(b.listeFiyati)}</td>}
                    <td><Rozet renk={BOLUM_DURUM[b.durum].renk}>{BOLUM_DURUM[b.durum].ad}</Rozet>{dr && dr.gecikenAdet > 0 && <> <Rozet renk="kirmizi">{dr.gecikenAdet} gecikmiş</Rozet></>}</td>
                    <td>{s?.cari.unvan ?? "—"}</td>
                    {fiyat && <><td className="text-right">{s ? formatPara(s.toplamTutar) : "—"}</td><td className="text-right">{dr ? formatPara(dr.kalan) : "—"}</td></>}
                  </tr>
                );
              })}
            </tbody>
          </Tablo>
        </Kart>
      )}

      {yonet && (
        <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          <Kart baslik="Toplu oluştur" aciklama="Bir blok için katları ve kat başına bölüm sayısını girin; numaralar sırayla verilir.">
            <Acilir ozet={<span className={butonSinifi("birincil", true)}>Bölümleri oluştur</span>}>
              <EylemFormu eylem={bolumTopluOlustur} className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*]:min-w-0">
                <input type="hidden" name="projeId" value={proje.id} />
                <Alan etiket="Blok"><Girdi name="blok" placeholder="A (boş olabilir)" /></Alan>
                <Alan etiket="İlk kat" ipucu="Bodrum −1, zemin 0"><SayiGirdi name="katBas" defaultValue="1" required /></Alan>
                <Alan etiket="Son kat"><SayiGirdi name="katBit" defaultValue="5" required /></Alan>
                <Alan etiket="Kat başına bölüm"><SayiGirdi name="katBasina" defaultValue="4" required /></Alan>
                <Alan etiket="Başlangıç no"><SayiGirdi name="baslangicNo" defaultValue="1" /></Alan>
                <Alan etiket="Tip"><Secim name="tip">{Object.entries(BOLUM_TIPI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
                <Alan etiket="Oda sayısı"><Girdi name="odaSayisi" placeholder="3+1" /></Alan>
                <Alan etiket="Brüt m²"><SayiGirdi name="brutM2" required placeholder="125" /></Alan>
                <Alan etiket="Liste fiyatı ₺ (KDV hariç)"><SayiGirdi name="listeFiyati" required /></Alan>
                <Alan etiket="Kat başına artış %" ipucu="Üst katlar daha pahalı"><SayiGirdi name="katArtis" placeholder="2" /></Alan>
                <div className="col-span-2 sm:col-span-3"><GonderButonu kucuk>Oluştur</GonderButonu></div>
              </EylemFormu>
            </Acilir>
          </Kart>
          <Kart baslik="Tek bölüm ekle">
            <Acilir ozet={<span className={butonSinifi("ikincil", true)}>+ Bölüm</span>}>
              <EylemFormu eylem={bolumKaydet} sifirla className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*]:min-w-0">
                <input type="hidden" name="projeId" value={proje.id} />
                <Alan etiket="Blok"><Girdi name="blok" /></Alan>
                <Alan etiket="Kat" zorunlu><Girdi name="kat" placeholder="Zemin" required /></Alan>
                <Alan etiket="No" zorunlu><Girdi name="no" placeholder="D1" required /></Alan>
                <Alan etiket="Tip"><Secim name="tip">{Object.entries(BOLUM_TIPI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
                <Alan etiket="Oda sayısı"><Girdi name="odaSayisi" /></Alan>
                <Alan etiket="Brüt m²" zorunlu><SayiGirdi name="brutM2" required /></Alan>
                <Alan etiket="Net m²"><SayiGirdi name="netM2" /></Alan>
                <Alan etiket="Liste fiyatı ₺" zorunlu><SayiGirdi name="listeFiyati" required /></Alan>
                <Alan etiket="Durum"><Secim name="durum"><option value="SATISTA">Satışta</option><option value="ARSA_SAHIBI">Arsa sahibine kalan</option><option value="SATIS_DISI">Satış dışı</option></Secim></Alan>
                <div className="col-span-2 sm:col-span-3"><GonderButonu kucuk>Ekle</GonderButonu></div>
              </EylemFormu>
            </Acilir>
          </Kart>
        </div>
      )}
    </>
  );
}
