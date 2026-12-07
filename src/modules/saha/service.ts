import "server-only";
import type { MaliyetBileseni, MaliyetKaynakTipi, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, type SayiGirdi } from "@/lib/para";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { IslemHatasi, projeYetkisiVar } from "@/modules/yetki/guard";

type Tx = Prisma.TransactionClient;

export async function sahaAyarlari() {
  const a = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  return {
    gunlukCalismaSaati: a?.gunlukCalismaSaati.toString() ?? "9",
    fazlaMesaiKatsayisi: a?.fazlaMesaiKatsayisi.toString() ?? "1.5",
    sahaKilitGun: a?.sahaKilitGun ?? 3,
  };
}

const bugunUtc = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

/**
 * Saha kaydı tarih kontrolü:
 *  - ileri tarihe kayıt girilemez (yarından sonrası)
 *  - "kilit süresi"nden eski kayıtları yalnızca saha:kilitli-duzenle yetkisi değiştirir
 *  - puantajda ay kapanmışsa kimse değiştiremez (önce ay açılmalı)
 */
export async function sahaTarihKontrol(u: OturumKullanicisi, projeId: string, tarih: Date, opt: { puantaj?: boolean } = {}) {
  const bugun = bugunUtc();
  if (tarih.getTime() > bugun.getTime() + 86_400_000) throw new IslemHatasi("İleri tarihli saha kaydı girilemez.");
  const { sahaKilitGun } = await sahaAyarlari();
  const sinir = new Date(bugun.getTime() - sahaKilitGun * 86_400_000);
  if (tarih < sinir && !projeYetkisiVar(u, projeId, "saha:kilitli-duzenle"))
    throw new IslemHatasi(`${sahaKilitGun} günden eski saha kayıtları kilitli. Düzeltme için şantiye şefine başvurun.`);
  if (opt.puantaj) {
    const kapali = await prisma.aylikPuantajKapanisi.findUnique({
      where: { projeId_yil_ay: { projeId, yil: tarih.getUTCFullYear(), ay: tarih.getUTCMonth() + 1 } },
    });
    if (kapali) throw new IslemHatasi(`${tarih.getUTCMonth() + 1}/${tarih.getUTCFullYear()} puantajı kapatılmış. Değişiklik için önce ayı açın.`);
  }
}

export function kilitliMi(tarih: Date, kilitGun: number) {
  return tarih < new Date(bugunUtc().getTime() - kilitGun * 86_400_000);
}

/** Maliyet defterine yaz (aynı kaynak için eski kaydı siler). Tutar 0 ise yalnızca siler. */
export async function maliyetYaz(tx: Tx, p: {
  projeId: string; kaynakTipi: MaliyetKaynakTipi; kaynakId: string; bilesen: MaliyetBileseni;
  tarih: Date; tutar: SayiGirdi; kesifKalemiId?: string | null; aciklama?: string;
}) {
  await tx.maliyetHareketi.deleteMany({ where: { kaynakTipi: p.kaynakTipi, kaynakId: p.kaynakId } });
  if (d(p.tutar).isZero()) return;
  await tx.maliyetHareketi.create({
    data: {
      projeId: p.projeId, kaynakTipi: p.kaynakTipi, kaynakId: p.kaynakId, bilesen: p.bilesen, tarih: p.tarih,
      tutar: d(p.tutar), tutarTry: d(p.tutar), kesifKalemiId: p.kesifKalemiId ?? null, aciklama: p.aciklama ?? null,
    },
  });
}

export async function maliyetSil(tx: Tx, kaynakTipi: MaliyetKaynakTipi, kaynakId: string) {
  await tx.maliyetHareketi.deleteMany({ where: { kaynakTipi, kaynakId } });
}

/** Belirtilen tarihte işte olan personel (işe giriş ≤ tarih ≤ işten çıkış) */
export function aktifPersonelKosulu(tarih: Date): Prisma.PersonelWhereInput {
  return {
    deletedAt: null,
    aktif: true,
    AND: [
      { OR: [{ iseGiris: null }, { iseGiris: { lte: tarih } }] },
      { OR: [{ istenCikis: null }, { istenCikis: { gte: tarih } }] },
    ],
  };
}

/** Projenin geçerli bütçe revizyonlarındaki (grup olmayan) keşif kalemleri — saha kayıtlarını kaleme bağlamak için */
export async function butceKalemleri(projeId: string) {
  const kalemler = await prisma.kesifKalemi.findMany({
    where: { grup: false, revizyon: { gecerliButce: true, kesif: { projeId } } },
    select: { id: true, pozNo: true, tanim: true, birim: true, miktar: true, revizyon: { select: { kesif: { select: { ad: true } } } } },
    orderBy: [{ revizyonId: "asc" }, { siraNo: "asc" }],
  });
  return kalemler.map((k) => ({ id: k.id, birim: k.birim, miktar: k.miktar, tanim: k.tanim, pozNo: k.pozNo, ad: `${k.pozNo ? `${k.pozNo} · ` : ""}${k.tanim}` }));
}
