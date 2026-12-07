import { RaporLinki } from "@/components/rapor-linki";
import Link from "next/link";
import { CalendarDays, Copy, Lock, Save } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { projeSayfasi } from "@/modules/proje/service";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { dunuKopyala, puantajKaydet } from "@/modules/puantaj/actions";
import { aktifPersonelKosulu, kilitliMi, sahaAyarlari } from "@/modules/saha/service";
import { PUANTAJ_KODU } from "@/modules/saha/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { BosDurum, ButonLink, Istatistik, Kart, SayfaBasligi, Uyari, clsx } from "@/components/ui";
import { TarihGezgini, gecerliTarih } from "@/components/tarih-gezgini";
import { TopluDoldur } from "@/components/toplu-doldur";
import { d, formatMiktar, formatPara } from "@/lib/para";
import { tarihDate } from "@/lib/sema";

export const metadata = { title: "Günlük Puantaj" };

export default async function Puantaj({ params, searchParams }: { params: Promise<{ projeId: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const { projeId } = await params;
  const tarihStr = gecerliTarih((await searchParams).tarih);
  const tarih = tarihDate(tarihStr);
  const { u, proje } = await projeSayfasi(projeId, "saha:giris");
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const ayar = await sahaAyarlari();
  const [personeller, kayitlar, kapanis] = await Promise.all([
    prisma.personel.findMany({ where: aktifPersonelKosulu(tarih), include: { meslek: true, taseron: { select: { unvan: true } } }, orderBy: [{ taseronCariId: { sort: "asc", nulls: "first" } }, { adSoyad: "asc" }] }),
    prisma.puantaj.findMany({ where: { projeId, tarih, deletedAt: null } }),
    prisma.aylikPuantajKapanisi.findUnique({ where: { projeId_yil_ay: { projeId, yil: tarih.getUTCFullYear(), ay: tarih.getUTCMonth() + 1 } } }),
  ]);
  const kmap = new Map(kayitlar.map((k) => [k.personelId, k]));
  // Bu tarihte işten çıkmış ama kaydı olan kişiler de görünsün
  const ekstra = kayitlar.filter((k) => !personeller.some((p) => p.id === k.personelId)).map((k) => k.personelId);
  const tum = ekstra.length ? [...personeller, ...(await prisma.personel.findMany({ where: { id: { in: ekstra } }, include: { meslek: true, taseron: { select: { unvan: true } } } }))] : personeller;
  const kilitli = !!kapanis || (kilitliMi(tarih, ayar.sahaKilitGun) && !projeYetkisiVar(u, projeId, "saha:kilitli-duzenle"));
  const calisan = kayitlar.filter((k) => k.durum === "CALISTI");
  const toplamGun = calisan.reduce((t, k) => t.add(k.gunDegeri), d(0));
  const toplamMesai = kayitlar.reduce((t, k) => t.add(k.fazlaMesaiSaat), d(0));
  const toplamTutar = kayitlar.reduce((t, k) => t.add(k.tutar), d(0));
  const yol = `/projeler/${projeId}/puantaj`;

  return (
    <>
      <SayfaBasligi
        ust={<><Link href="/projeler" className="hover:underline">Projeler</Link> / <Link href={`/projeler/${projeId}`} className="hover:underline">{proje.ad}</Link></>}
        baslik="Günlük Puantaj"
        eylem={<><RaporLinki projeId={projeId} tur="puantaj" tarih={tarihStr} /><ButonLink href={`${yol}/aylik?ay=${tarihStr.slice(0, 7)}`}><CalendarDays className="size-4" /> Aylık puantaj</ButonLink></>}
      />
      <div className="mb-4"><TarihGezgini yol={yol} tarih={tarihStr} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Çalışan" deger={`${calisan.length} kişi`} alt={`${formatMiktar(toplamGun)} gün`} />
        <Istatistik etiket="Fazla mesai" deger={`${formatMiktar(toplamMesai)} saat`} />
        <Istatistik etiket="Girilmeyen" deger={`${tum.length - kayitlar.length} kişi`} renk={tum.length - kayitlar.length > 0 ? "kirmizi" : undefined} />
        {fiyat && <Istatistik etiket="Günün işçilik maliyeti" deger={formatPara(toplamTutar)} />}
      </div>
      {kapanis && <div className="mb-4"><Uyari tur="uyari"><Lock className="mr-1 inline size-4" />Bu ayın puantajı kapatılmış; değişiklik yapılamaz.</Uyari></div>}
      {!kapanis && kilitli && <div className="mb-4"><Uyari tur="uyari"><Lock className="mr-1 inline size-4" />{ayar.sahaKilitGun} günden eski kayıtlar kilitli. Düzeltme için şantiye şefine başvurun.</Uyari></div>}

      {tum.length === 0 ? (
        <Kart><BosDurum baslik="Bu tarihte aktif personel yok" aciklama="Önce Personel menüsünden personel kartlarını oluşturun.">
          {projeYetkisiVar(u, projeId, "personel:yonet") && <ButonLink href="/personel" tur="birincil">Personel ekle</ButonLink>}
        </BosDurum></Kart>
      ) : (
        <>
          {!kilitli && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <TopluDoldur formId="puantaj-satirlar" />
              <EylemFormu eylem={dunuKopyala} mesajGizle>
                <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
                <GonderButonu tur="ikincil" kucuk><Copy className="size-3.5" /> Son günü kopyala</GonderButonu>
              </EylemFormu>
            </div>
          )}
          <Kart govdeSinifi="p-0 sm:p-0">
            <EylemFormu eylem={puantajKaydet} cevrimdisi={{ eylem: "puantajKaydet", etiket: `Puantaj ${tarihStr}` }}>
              <input type="hidden" name="projeId" value={projeId} /><input type="hidden" name="tarih" value={tarihStr} />
              <div id="puantaj-satirlar" className="divide-y divide-slate-100">
                <div className="hidden grid-cols-[minmax(0,1fr)_9rem_5rem_6rem_minmax(0,12rem)_8rem] gap-3 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 md:grid">
                  <span>Personel</span><span>Durum</span><span>Gün</span><span>Mesai (saat)</span><span>Not</span><span className="text-right">{fiyat ? "Tutar" : ""}</span>
                </div>
                {tum.map((p) => {
                  const k = kmap.get(p.id);
                  return (
                    <div key={p.id} className={clsx("grid grid-cols-2 items-center gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_9rem_5rem_6rem_minmax(0,12rem)_8rem] md:gap-3", !k && "bg-amber-50/40")}>
                      <input type="hidden" name="pid" value={p.id} />
                      <div className="col-span-2 min-w-0 md:col-span-1">
                        <div className="truncate font-medium">{p.adSoyad}</div>
                        <div className="truncate text-xs text-slate-500">{p.meslek.ad}{p.taseron ? ` · ${p.taseron.unvan}` : ""}</div>
                      </div>
                      <select name={`kod_${p.id}`} data-kod defaultValue={k?.durum ?? ""} disabled={kilitli} aria-label="Durum"
                        className="min-h-11 rounded-lg px-2 text-sm ring-1 ring-slate-300">
                        <option value="">— girilmedi —</option>
                        {Object.entries(PUANTAJ_KODU).map(([kod, x]) => <option key={kod} value={kod}>{x.kisa} · {x.ad}</option>)}
                      </select>
                      <select name={`gun_${p.id}`} defaultValue={k && k.durum === "CALISTI" ? String(Number(k.gunDegeri)) : "1"} disabled={kilitli} aria-label="Gün" className="min-h-11 rounded-lg px-2 text-sm ring-1 ring-slate-300">
                        <option value="1">Tam gün</option><option value="0.5">Yarım gün</option>
                      </select>
                      <input name={`mesai_${p.id}`} inputMode="decimal" defaultValue={k && Number(k.fazlaMesaiSaat) ? String(Number(k.fazlaMesaiSaat)) : ""} placeholder="Mesai sa." disabled={kilitli} aria-label="Fazla mesai saat" className="rakam min-h-11 rounded-lg px-2 text-right text-sm ring-1 ring-slate-300" />
                      <input name={`not_${p.id}`} defaultValue={k?.aciklama ?? ""} placeholder="Not" disabled={kilitli} aria-label="Not" className="min-h-11 rounded-lg px-2 text-sm ring-1 ring-slate-300" />
                      <div className="rakam text-right text-sm">{fiyat && k ? formatPara(k.tutar) : ""}</div>
                    </div>
                  );
                })}
              </div>
              {!kilitli && (
                <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
                  <span className="text-xs text-slate-500">Durumu boş bırakılan kişinin kaydı silinir.</span>
                  <GonderButonu><Save className="size-4" /> Puantajı kaydet</GonderButonu>
                </div>
              )}
            </EylemFormu>
          </Kart>
        </>
      )}
    </>
  );
}
