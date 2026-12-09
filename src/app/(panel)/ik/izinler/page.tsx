import Link from "next/link";
import type { BelgeDurumu, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { IZIN_TURU } from "@/modules/ik/service";
import { Acilir, BosDurum, Kart, Rozet, SayfaBasligi, Secim, Tablo, butonSinifi } from "@/components/ui";
import { BELGE_DURUM, tarihTR } from "@/lib/etiket";
import { IkSekmeleri, IzinFormu, IzinIslemleri } from "../ortak";

export const metadata = { title: "İzinler" };

export default async function Izinler({ searchParams }: { searchParams: Promise<{ durum?: string; yil?: string }> }) {
  await sayfaYetkisi("ik:yonet");
  const q = await searchParams;
  // Yıl seçilmezse: bu yılın başından itibaren (gelecek yıla sarkan/planlanan izinler dahil)
  const yil = Number(q.yil) || new Date().getUTCFullYear();
  const tarihFiltresi = q.yil ? { baslangic: { lte: new Date(Date.UTC(yil, 11, 31)) } } : {};
  const where: Prisma.IzinKaydiWhereInput = {
    personel: { deletedAt: null },
    ...tarihFiltresi, bitis: { gte: new Date(Date.UTC(yil, 0, 1)) },
    ...(q.durum ? { durum: q.durum as BelgeDurumu } : {}),
  };
  const [izinler, personeller] = await Promise.all([
    prisma.izinKaydi.findMany({ where, include: { personel: { select: { id: true, adSoyad: true } } }, orderBy: { baslangic: "desc" }, take: 500 }),
    prisma.personel.findMany({ where: { deletedAt: null, aktif: true, taseronCariId: null }, select: { id: true, adSoyad: true }, orderBy: { adSoyad: "asc" } }),
  ]);
  return (
    <>
      <SayfaBasligi baslik="İzinler" aciklama="Kadrolu personel izin talepleri. Yıllık izin günü hesaplanırken pazar günleri sayılmaz." />
      <IkSekmeleri aktif="/ik/izinler" />
      <Kart className="mb-5">
        <Acilir ozet={<span className={butonSinifi("birincil")}>+ İzin talebi</span>}>
          <IzinFormu personeller={personeller} />
        </Acilir>
      </Kart>
      <Kart govdeSinifi="p-0 sm:p-0">
        <form className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <Secim name="yil" defaultValue={q.yil ?? ""} className="w-36"><option value="">{yil} ve sonrası</option>{[yil + 1, yil, yil - 1, yil - 2].map((y) => <option key={y}>{y}</option>)}</Secim>
          <Secim name="durum" defaultValue={q.durum ?? ""} className="w-40"><option value="">Tüm durumlar</option>{(["ONAYDA", "ONAYLANDI", "REDDEDILDI", "IPTAL"] as const).map((k) => <option key={k} value={k}>{BELGE_DURUM[k].ad}</option>)}</Secim>
          <button className={butonSinifi("ikincil")}>Filtrele</button>
        </form>
        {izinler.length === 0 ? <div className="p-4"><BosDurum baslik="İzin kaydı yok" /></div> : (
          <Tablo>
            <thead><tr><th>Personel</th><th>Tür</th><th>Tarih</th><th className="text-right">Gün</th><th>Durum</th><th className="text-right">İşlem</th></tr></thead>
            <tbody>
              {izinler.map((i) => (
                <tr key={i.id} data-izin={i.personel.adSoyad}>
                  <td><Link href={`/personel/${i.personel.id}`} className="font-medium hover:underline">{i.personel.adSoyad}</Link>{i.aciklama && <div className="text-xs text-slate-500">{i.aciklama}</div>}</td>
                  <td>{IZIN_TURU[i.tur]}</td>
                  <td className="rakam text-xs">{tarihTR(i.baslangic)} – {tarihTR(i.bitis)}</td>
                  <td className="rakam text-right">{Number(i.gun)}</td>
                  <td><Rozet renk={BELGE_DURUM[i.durum].renk}>{BELGE_DURUM[i.durum].ad}</Rozet></td>
                  <td className="text-right"><IzinIslemleri id={i.id} durum={i.durum} /></td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}

