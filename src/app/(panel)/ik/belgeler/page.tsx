import Link from "next/link";
import type { BelgeTuru, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { belgeDurumu, BELGE_TURU, BELGE_UYARI_GUN } from "@/modules/ik/service";
import { belgeSil } from "@/modules/ik/actions";
import { bugunUTC } from "@/modules/ik/hesap";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, BosDurum, Kart, Rozet, SayfaBasligi, Secim, Tablo, butonSinifi } from "@/components/ui";
import { tarihTR } from "@/lib/etiket";
import { BelgeFormu, IkSekmeleri } from "../ortak";

export const metadata = { title: "Personel Belgeleri" };

export default async function Belgeler({ searchParams }: { searchParams: Promise<{ tur?: string; durum?: string }> }) {
  await sayfaYetkisi("ik:yonet");
  const q = await searchParams;
  const bugun = bugunUTC();
  const sinir = new Date(bugun.getTime() + BELGE_UYARI_GUN * 86_400_000);
  const where: Prisma.PersonelBelgesiWhereInput = {
    personel: { deletedAt: null, aktif: true },
    ...(q.tur ? { tur: q.tur as BelgeTuru } : {}),
    ...(q.durum === "gecmis" ? { gecerlilikBitis: { lt: bugun } } : q.durum === "yaklasan" ? { gecerlilikBitis: { gte: bugun, lte: sinir } } : {}),
  };
  const [belgeler, personeller] = await Promise.all([
    prisma.personelBelgesi.findMany({ where, include: { personel: { select: { id: true, adSoyad: true, taseron: { select: { unvan: true } } } } }, orderBy: [{ gecerlilikBitis: { sort: "asc", nulls: "last" } }], take: 1000 }),
    prisma.personel.findMany({ where: { deletedAt: null, aktif: true }, select: { id: true, adSoyad: true }, orderBy: { adSoyad: "asc" } }),
  ]);
  return (
    <>
      <SayfaBasligi baslik="Personel Belgeleri" aciklama="İSG eğitimi, sağlık raporu, mesleki yeterlilik, operatör belgesi… Süresi dolmadan 30 gün önce uyarılır." />
      <IkSekmeleri aktif="/ik/belgeler" />
      <Kart className="mb-5">
        <Acilir ozet={<span className={butonSinifi("birincil")}>+ Belge ekle</span>}>
          <BelgeFormu personeller={personeller} />
        </Acilir>
      </Kart>
      <Kart govdeSinifi="p-0 sm:p-0">
        <form className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <Secim name="tur" defaultValue={q.tur ?? ""} className="w-48"><option value="">Tüm türler</option>{Object.entries(BELGE_TURU).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim>
          <Secim name="durum" defaultValue={q.durum ?? ""} className="w-48"><option value="">Hepsi</option><option value="gecmis">Süresi geçmiş</option><option value="yaklasan">30 gün içinde dolacak</option></Secim>
          <button className={butonSinifi("ikincil")}>Filtrele</button>
        </form>
        {belgeler.length === 0 ? <div className="p-4"><BosDurum baslik="Belge yok" /></div> : (
          <Tablo>
            <thead><tr><th>Personel</th><th>Belge</th><th>No</th><th>Veriliş</th><th>Bitiş</th><th>Durum</th><th /></tr></thead>
            <tbody>
              {belgeler.map((b) => { const dr = belgeDurumu(b.gecerlilikBitis, bugun); return (
                <tr key={b.id}>
                  <td><Link href={`/personel/${b.personel.id}`} className="font-medium hover:underline">{b.personel.adSoyad}</Link>{b.personel.taseron && <div className="text-xs text-slate-500">{b.personel.taseron.unvan}</div>}</td>
                  <td>{b.ad}<div className="text-xs text-slate-500">{BELGE_TURU[b.tur]}</div></td>
                  <td className="text-xs">{b.belgeNo ?? "—"}</td>
                  <td className="rakam text-xs">{tarihTR(b.verilisTarihi)}</td>
                  <td className="rakam text-xs">{tarihTR(b.gecerlilikBitis)}</td>
                  <td><Rozet renk={dr.renk}>{dr.ad}</Rozet></td>
                  <td className="text-right"><SilButonu eylem={belgeSil} id={b.id} onay={`${b.ad} silinsin mi?`} /></td>
                </tr>
              ); })}
            </tbody>
          </Tablo>
        )}
      </Kart>
    </>
  );
}
