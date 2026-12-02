import { Plus } from "lucide-react";
import type { Ekipman } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi, yetkiVar } from "@/modules/yetki/guard";
import { ekipmanKaydet } from "@/modules/ekipman/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, BosDurum, Girdi, Kart, Onay, Rozet, SayfaBasligi, SayiGirdi, Secim, butonSinifi } from "@/components/ui";
import { BIRIM_ETIKET } from "@/lib/birim";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Ekipmanlar" };
const SAHIPLIK = { OZMAL: "Öz mal", KIRALIK: "Kiralık", TASERON: "Taşeron", LEASING: "Leasing" } as const;
const TURLER = ["Ekskavatör", "Kazıcı yükleyici (JCB)", "Loder", "Dozer", "Greyder", "Silindir", "Kule vinç", "Mobil vinç", "Kamyon", "Damperli kamyon", "Beton pompası", "Jeneratör", "Forklift", "Manlift", "Kompresör", "Diğer"];

export default async function Ekipmanlar() {
  const u = await sayfaYetkisi("saha:giris");
  const fiyat = yetkiVar(u, "fiyat:goruntule");
  const [liste, cariler] = await Promise.all([
    prisma.ekipman.findMany({ where: { deletedAt: null }, include: { cari: { select: { unvan: true } } }, orderBy: [{ aktif: "desc" }, { tur: "asc" }, { ad: "asc" }] }),
    prisma.cari.findMany({ where: { deletedAt: null, OR: [{ tipler: { has: "TEDARIKCI" } }, { tipler: { has: "TASERON" } }] }, select: { id: true, unvan: true }, orderBy: { unvan: "asc" } }),
  ]);
  return (
    <>
      <SayfaBasligi baslik="Ekipmanlar" aciklama="İş makineleri, vinçler, kamyonlar. Saatlik, günlük, seferlik veya aylık fiyatla puantaja girer." />
      <Kart className="mb-5"><Acilir ozet={<span className={butonSinifi("birincil")}><Plus className="size-4" /> Yeni ekipman</span>}><EkipmanFormu cariler={cariler} /></Acilir></Kart>
      <Kart govdeSinifi="p-0 sm:p-0">
        {liste.length === 0 ? <div className="p-4"><BosDurum baslik="Ekipman yok" /></div> : (
          <ul className="divide-y divide-slate-100">
            {liste.map((e) => (
              <li key={e.id} className="px-4 py-3">
                <details>
                  <summary className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">{e.kod}</span><span className="font-medium">{e.ad}</span>
                    <span className="text-sm text-slate-500">{e.tur}{e.plakaSeriNo ? ` · ${e.plakaSeriNo}` : ""}</span>
                    <Rozet>{SAHIPLIK[e.sahiplik]}</Rozet>{e.cari && <span className="text-xs text-slate-500">{e.cari.unvan}</span>}
                    {!e.aktif && <Rozet renk="kirmizi">Pasif</Rozet>}
                    <span className="rakam ml-auto text-xs text-slate-500">{fiyat && e.birimFiyat ? `${formatPara(e.birimFiyat)} / ${BIRIM_ETIKET[e.birim]}` : BIRIM_ETIKET[e.birim]}</span>
                  </summary>
                  <div className="mt-3"><EkipmanFormu ekipman={e} cariler={cariler} /></div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}

function EkipmanFormu({ ekipman: e, cariler }: { ekipman?: Ekipman; cariler: { id: string; unvan: string }[] }) {
  return (
    <EylemFormu eylem={ekipmanKaydet} sifirla={!e} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {e && <input type="hidden" name="id" value={e.id} />}
      <Alan etiket="Kod" zorunlu><Girdi name="kod" defaultValue={e?.kod} placeholder="EKP-001" required /></Alan>
      <Alan etiket="Ad" zorunlu className="lg:col-span-2"><Girdi name="ad" defaultValue={e?.ad} placeholder="JCB 3CX kazıcı yükleyici" required /></Alan>
      <Alan etiket="Tür" zorunlu><Secim name="tur" defaultValue={e?.tur ?? ""} required><option value="">—</option>{TURLER.map((t) => <option key={t}>{t}</option>)}</Secim></Alan>
      <Alan etiket="Plaka / seri no"><Girdi name="plakaSeriNo" defaultValue={e?.plakaSeriNo ?? ""} /></Alan>
      <Alan etiket="Sahiplik"><Secim name="sahiplik" defaultValue={e?.sahiplik ?? "KIRALIK"}>{Object.entries(SAHIPLIK).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
      <Alan etiket="Firma" ipucu="Kiralayan / taşeron / leasing"><Secim name="cariId" defaultValue={e?.cariId ?? ""}><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}</Secim></Alan>
      <Alan etiket="Fiyat birimi"><Secim name="birim" defaultValue={e?.birim ?? "SAAT"}><option value="SAAT">Saat</option><option value="GUN">Gün</option><option value="SEFER">Sefer</option><option value="AY">Ay (aylık kira)</option></Secim></Alan>
      <Alan etiket="Birim fiyat (₺)"><SayiGirdi name="birimFiyat" defaultValue={e?.birimFiyat ? String(e.birimFiyat) : ""} /></Alan>
      <div className="flex flex-wrap items-end gap-4 sm:col-span-2 lg:col-span-3">
        <Onay name="operatorDahil" etiket="Operatör dahil" defaultChecked={e ? e.operatorDahil : true} />
        <Onay name="yakitDahil" etiket="Yakıt dahil" defaultChecked={e?.yakitDahil} />
        {e && <Onay name="aktif" etiket="Aktif" defaultChecked={e.aktif} />}
      </div>
      <div className="flex items-end"><GonderButonu>{e ? "Kaydet" : "Ekle"}</GonderButonu></div>
    </EylemFormu>
  );
}
