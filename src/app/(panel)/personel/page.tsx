import Link from "next/link";
import { IdCard, Plus, Search } from "lucide-react";
import type { Meslek, Personel, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { meslekEkle, personelKaydet } from "@/modules/personel/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Onay, Rozet, SayfaBasligi, SayiGirdi, Secim, butonSinifi } from "@/components/ui";
import { tarihInput } from "@/lib/etiket";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Personel" };
const UCRET = { GUNLUK: "Günlük yevmiye", SAATLIK: "Saatlik", AYLIK: "Aylık maaş" } as const;

export default async function PersonelSayfasi({ searchParams }: { searchParams: Promise<{ q?: string; durum?: string }> }) {
  const { q, durum } = await searchParams;
  const u = await sayfaYetkisi("personel:yonet");
  const fiyat = yetkiVar(u, "fiyat:goruntule");
  const where: Prisma.PersonelWhereInput = {
    deletedAt: null,
    ...(durum === "pasif" ? { aktif: false } : durum === "hepsi" ? {} : { aktif: true }),
    ...(q ? { OR: [{ adSoyad: { contains: q, mode: "insensitive" } }, { tcKimlikNo: { contains: q } }] } : {}),
  };
  const [personeller, meslekler, taseronlar] = await Promise.all([
    prisma.personel.findMany({ where, include: { meslek: true, taseron: { select: { unvan: true } } }, orderBy: [{ taseronCariId: { sort: "asc", nulls: "first" } }, { adSoyad: "asc" }], take: 500 }),
    prisma.meslek.findMany({ orderBy: { ad: "asc" } }),
    prisma.cari.findMany({ where: { tipler: { has: "TASERON" }, deletedAt: null }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
  ]);
  const ucret = (p: Personel) => (p.ucretTipi === "GUNLUK" ? p.gunlukUcret : p.ucretTipi === "SAATLIK" ? p.saatlikUcret : p.aylikUcret);

  return (
    <>
      <SayfaBasligi baslik="Personel" aciklama="Kendi personeliniz ve taşeron işçileri. Ücret değişikliği geçmiş puantajları etkilemez." />
      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Kart className="lg:col-span-2">
          <Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni personel</span>}>
            <PersonelFormu meslekler={meslekler} taseronlar={taseronlar} />
          </Acilir>
        </Kart>
        <Kart>
          <Acilir ozet={<span className={butonSinifi("ikincil")}><Plus className="size-4" /> Meslek ekle</span>}>
            <EylemFormu eylem={meslekEkle} sifirla className="space-y-2">
              <Alan etiket="Meslek adı"><Girdi name="ad" placeholder="Örn. Seramikçi" required /></Alan>
              <Alan etiket="Maliyet türü"><Secim name="varsayilanBilesen"><option value="ISCILIK">İşçilik</option><option value="MAKINE">Makine (operatör)</option><option value="GENEL_GIDER">Genel gider (bekçi, aşçı…)</option></Secim></Alan>
              <GonderButonu kucuk>Ekle</GonderButonu>
            </EylemFormu>
          </Acilir>
        </Kart>
      </div>
      <Kart govdeSinifi="p-0 sm:p-0">
        <form className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <Girdi name="q" defaultValue={q} placeholder="Ad soyad veya TC…" className="flex-1" />
          <Secim name="durum" defaultValue={durum ?? ""} className="w-36"><option value="">Aktif</option><option value="pasif">Pasif</option><option value="hepsi">Hepsi</option></Secim>
          <button className={butonSinifi("ikincil")} aria-label="Ara"><Search className="size-4" /></button>
        </form>
        {personeller.length === 0 ? <div className="p-4"><BosDurum baslik="Personel yok" /></div> : (
          <ul className="divide-y divide-slate-100">
            {personeller.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <details>
                  <summary className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{p.adSoyad}</span>
                    <span className="text-sm text-slate-500">{p.meslek.ad}</span>
                    {p.taseron ? <Rozet renk="turuncu">{p.taseron.unvan}</Rozet> : <Rozet renk="mavi">Kadrolu</Rozet>}
                    {!p.aktif && <Rozet renk="kirmizi">Pasif</Rozet>}
                    <span className="rakam ml-auto text-xs text-slate-500">{UCRET[p.ucretTipi]}{fiyat && ucret(p) ? ` · ${formatPara(ucret(p))}` : ""}</span>
                  </summary>
                  <Link href={`/personel/${p.id}`} className="mt-3 inline-flex items-center gap-1 text-sm text-marka-700 hover:underline"><IdCard className="size-4" /> Özlük dosyası (belgeler, izinler, SGK)</Link>
                  <div className="mt-3"><PersonelFormu personel={p} meslekler={meslekler} taseronlar={taseronlar} /></div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}

function PersonelFormu({ personel: p, meslekler, taseronlar }: { personel?: Personel; meslekler: Meslek[]; taseronlar: { id: string; unvan: string }[] }) {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return (
    <EylemFormu eylem={personelKaydet} sifirla={!p} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Alan etiket="Ad soyad" zorunlu><Girdi name="adSoyad" defaultValue={p?.adSoyad} required /></Alan>
      <Alan etiket="TC kimlik no"><Girdi name="tcKimlikNo" inputMode="numeric" maxLength={11} defaultValue={s(p?.tcKimlikNo)} /></Alan>
      <Alan etiket="Telefon"><Girdi name="telefon" type="tel" defaultValue={s(p?.telefon)} /></Alan>
      <Alan etiket="Meslek" zorunlu><Secim name="meslekId" defaultValue={p?.meslekId ?? ""} required><option value="">—</option>{meslekler.map((m) => <option key={m.id} value={m.id}>{m.ad}</option>)}</Secim></Alan>
      <Alan etiket="Bağlı olduğu firma" ipucu="Boş = kendi personelimiz"><Secim name="taseronCariId" defaultValue={s(p?.taseronCariId)}><option value="">Kadrolu (kendi personelimiz)</option>{taseronlar.map((t) => <option key={t.id} value={t.id}>{t.unvan}</option>)}</Secim></Alan>
      <Alan etiket="Yaka"><Secim name="yakaTipi" defaultValue={p?.yakaTipi ?? "MAVI_YAKA"}><option value="MAVI_YAKA">Mavi yaka</option><option value="BEYAZ_YAKA">Beyaz yaka</option></Secim></Alan>
      <Alan etiket="Görev / unvan"><Girdi name="gorevUnvani" defaultValue={s(p?.gorevUnvani)} /></Alan>
      <Alan etiket="Ücret tipi"><Secim name="ucretTipi" defaultValue={p?.ucretTipi ?? "GUNLUK"}>{Object.entries(UCRET).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
      <Alan etiket="Günlük yevmiye (₺)"><SayiGirdi name="gunlukUcret" defaultValue={s(p?.gunlukUcret)} /></Alan>
      <Alan etiket="Saatlik ücret (₺)"><SayiGirdi name="saatlikUcret" defaultValue={s(p?.saatlikUcret)} /></Alan>
      <Alan etiket="Aylık maaş (₺)"><SayiGirdi name="aylikUcret" defaultValue={s(p?.aylikUcret)} /></Alan>
      <Alan etiket="Mesai saat ücreti (₺)" ipucu="Boşsa otomatik (×1,5)"><SayiGirdi name="fazlaMesaiSaatUcreti" defaultValue={s(p?.fazlaMesaiSaatUcreti)} /></Alan>
      <Alan etiket="İşe giriş"><Girdi type="date" name="iseGiris" defaultValue={tarihInput(p?.iseGiris)} /></Alan>
      <Alan etiket="SGK giriş"><Girdi type="date" name="sgkGirisTarihi" defaultValue={tarihInput(p?.sgkGirisTarihi)} /></Alan>
      <Alan etiket="İşten çıkış"><Girdi type="date" name="istenCikis" defaultValue={tarihInput(p?.istenCikis)} /></Alan>
      <Alan etiket="IBAN"><Girdi name="iban" defaultValue={s(p?.iban)} /></Alan>
      {p && <Onay name="aktif" etiket="Aktif" defaultChecked={p.aktif} />}
      <div className="flex items-end sm:col-span-2 lg:col-span-4"><GonderButonu>{p ? "Kaydet" : "Ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}
