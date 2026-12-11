import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, projeYetkisiVar } from "@/modules/yetki/guard";
import { bolumKaydet, bolumSil, satisOlustur } from "@/modules/satis/actions";
import { BOLUM_DURUM, BOLUM_TIPI, SATIS_DURUM } from "@/modules/satis/service";
import { ayEkle } from "@/modules/satis/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Tablo, Uyari, butonSinifi } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { formatPara } from "@/lib/para";
import { m2 } from "../../ortak";
import { PlanAlanlari } from "../../ortak-plan";

export const metadata = { title: "Bağımsız bölüm" };

export default async function BolumDetay({ params }: { params: Promise<{ bolumId: string }> }) {
  const { bolumId } = await params;
  const u = await oturumGerekli();
  const b = await prisma.bagimsizBolum.findUnique({ where: { id: bolumId }, include: { proje: { select: { id: true, ad: true } }, satislar: { orderBy: { createdAt: "desc" }, include: { cari: { select: { unvan: true } } } } } });
  if (!b || !projeYetkisiVar(u, b.projeId, "satis:goruntule")) notFound();
  const yonet = projeYetkisiVar(u, b.projeId, "satis:yonet");
  const aktif = b.satislar.find((s) => s.durum !== "IPTAL");
  const musteriler = yonet ? await prisma.cari.findMany({ where: { deletedAt: null, tipler: { has: "MUSTERI" } }, orderBy: { unvan: "asc" }, select: { id: true, unvan: true } }) : [];
  const bugunT = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const bugun = bugunT.toISOString().slice(0, 10);
  const birAySonra = ayEkle(bugunT, 1).toISOString().slice(0, 10);
  const satilabilir = !aktif && b.durum !== "SATIS_DISI";

  return (
    <>
      <SayfaBasligi
        ust={<><Link href={`/satis?proje=${b.projeId}`} className="hover:underline">Satış</Link> / {b.proje.ad}</>}
        baslik={<span className="inline-flex flex-wrap items-center gap-2">{b.kod}<Rozet renk={BOLUM_DURUM[b.durum].renk}>{BOLUM_DURUM[b.durum].ad}</Rozet></span>}
        aciklama={`${BOLUM_TIPI[b.tip]}${b.odaSayisi ? ` ${b.odaSayisi}` : ""} · ${b.kat}${/^\d+$/.test(b.kat) ? ". kat" : ""} · brüt ${m2(b.brutM2)}${b.netM2 ? ` · net ${m2(b.netM2)}` : ""} · liste ${formatPara(b.listeFiyati)} + KDV`}
        eylem={yonet && b.satislar.length === 0 && <SilButonu eylem={bolumSil} id={b.id} onay={`${b.kod} silinsin mi?`} />}
      />
      {aktif && <div className="mb-5"><Uyari>Bu bölüm {aktif.cari.unvan} adına {SATIS_DURUM[aktif.durum].ad.toLocaleLowerCase("tr")}: <Link href={`/satis/${aktif.id}`} className="font-medium underline">{aktif.no}</Link></Uyari></div>}

      {yonet && satilabilir && (
        <Kart className="mb-5" baslik="Satış / rezervasyon" aciklama="Alıcıyı seçin ya da yeni alıcı bilgilerini yazın. Ödeme planı KDV dahil tutar üzerinden oluşturulur.">
          <EylemFormu eylem={satisOlustur} className="space-y-4">
            <input type="hidden" name="bolumId" value={b.id} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
              <Alan etiket="İşlem"><Secim name="durum"><option value="SATILDI">Satış</option><option value="REZERVE">Rezervasyon (kaparo)</option></Secim></Alan>
              <Alan etiket="Tarih"><Girdi type="date" name="tarih" defaultValue={bugun} required /></Alan>
              <Alan etiket="Satış fiyatı ₺ (KDV hariç)" zorunlu><SayiGirdi name="satisFiyati" defaultValue={b.listeFiyati.toString().replace(".", ",")} required /></Alan>
              <Alan etiket="KDV %" ipucu="Konut: m² ve değere göre %1/%10/%20"><Secim name="kdvOrani" defaultValue="1"><option value="1">%1</option><option value="10">%10</option><option value="20">%20</option><option value="0">%0 (istisna)</option></Secim></Alan>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
              <Alan etiket="Kayıtlı alıcı"><Secim name="cariId"><option value="">— yeni alıcı —</option>{musteriler.map((m) => <option key={m.id} value={m.id}>{m.unvan}</option>)}</Secim></Alan>
              <Alan etiket="Yeni alıcı adı soyadı / unvan"><Girdi name="yeniUnvan" placeholder="Ayşe Yılmaz" /></Alan>
              <Alan etiket="Telefon"><Girdi name="yeniTelefon" inputMode="tel" placeholder="0532 …" /></Alan>
              <Alan etiket="TC kimlik / vergi no"><Girdi name="yeniTckn" inputMode="numeric" /></Alan>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
              <Alan etiket="Rezervasyon bitişi" ipucu="Yalnız rezervasyonda"><Girdi type="date" name="rezervasyonBitis" /></Alan>
              <div className="col-span-1 sm:col-span-3"><Alan etiket="Açıklama"><Girdi name="aciklama" placeholder="Örn. otopark dahil" /></Alan></div>
            </div>
            <div><div className="mb-2 text-sm font-medium">Ödeme planı</div><PlanAlanlari bugun={bugun} ilkVade={birAySonra} /></div>
            <GonderButonu>Kaydet ve ödeme planını oluştur</GonderButonu>
          </EylemFormu>
        </Kart>
      )}

      {b.satislar.length > 0 && (
        <Kart className="mb-5" baslik="Satış geçmişi" govdeSinifi="p-0 sm:p-0">
          <Tablo>
            <thead><tr><th>No</th><th>Tarih</th><th>Alıcı</th><th>Durum</th><th className="text-right">Tutar (KDV dahil)</th><th>İptal nedeni</th></tr></thead>
            <tbody className="rakam">
              {b.satislar.map((s) => (
                <tr key={s.id}><td><Link href={`/satis/${s.id}`} className="text-marka-700 hover:underline">{s.no}</Link></td><td>{tarihTR(s.tarih)}</td><td>{s.cari.unvan}</td><td><Rozet renk={SATIS_DURUM[s.durum].renk}>{SATIS_DURUM[s.durum].ad}</Rozet></td><td className="text-right">{formatPara(s.toplamTutar)}</td><td className="text-xs">{s.iptalNedeni ?? ""}</td></tr>
              ))}
            </tbody>
          </Tablo>
        </Kart>
      )}

      {yonet && (
        <Kart baslik="Bölüm bilgileri">
          <Acilir ozet={<span className={butonSinifi("ikincil", true)}>Düzenle</span>}>
            <EylemFormu eylem={bolumKaydet} className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
              <input type="hidden" name="id" value={b.id} /><input type="hidden" name="projeId" value={b.projeId} />
              <Alan etiket="Blok"><Girdi name="blok" defaultValue={b.blok ?? ""} /></Alan>
              <Alan etiket="Kat"><Girdi name="kat" defaultValue={b.kat} required /></Alan>
              <Alan etiket="No"><Girdi name="no" defaultValue={b.no} required /></Alan>
              <Alan etiket="Tip"><Secim name="tip" defaultValue={b.tip}>{Object.entries(BOLUM_TIPI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
              <Alan etiket="Oda sayısı"><Girdi name="odaSayisi" defaultValue={b.odaSayisi ?? ""} /></Alan>
              <Alan etiket="Brüt m²"><SayiGirdi name="brutM2" defaultValue={b.brutM2.toString().replace(".", ",")} required /></Alan>
              <Alan etiket="Net m²"><SayiGirdi name="netM2" defaultValue={b.netM2?.toString().replace(".", ",") ?? ""} /></Alan>
              <Alan etiket="Cephe"><Girdi name="cephe" defaultValue={b.cephe ?? ""} placeholder="Güney" /></Alan>
              <Alan etiket="Liste fiyatı ₺"><SayiGirdi name="listeFiyati" defaultValue={b.listeFiyati.toString().replace(".", ",")} required /></Alan>
              {!aktif && <Alan etiket="Durum"><Secim name="durum" defaultValue={b.durum}><option value="SATISTA">Satışta</option><option value="ARSA_SAHIBI">Arsa sahibine kalan</option><option value="SATIS_DISI">Satış dışı</option></Secim></Alan>}
              <div className="col-span-2"><Alan etiket="Açıklama"><Girdi name="aciklama" defaultValue={b.aciklama ?? ""} /></Alan></div>
              <div className="col-span-2 sm:col-span-4"><GonderButonu kucuk>Kaydet</GonderButonu></div>
            </EylemFormu>
          </Acilir>
        </Kart>
      )}
    </>
  );
}
