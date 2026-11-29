"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Birim, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, onayKutusu, opsMetin, opsSayi, opsUuid, uuid } from "@/lib/sema";
import { miktar3 } from "@/lib/para";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { birimFiyatCoz, tutarHesapla } from "@/modules/poz/hesap";

const yol = (projeId: string, kesifId?: string) => (kesifId ? `/projeler/${projeId}/kesif/${kesifId}` : `/projeler/${projeId}/kesif`);

async function revizyonGetir(revizyonId: string) {
  const r = await prisma.kesifRevizyonu.findUnique({ where: { id: revizyonId }, include: { kesif: true } });
  if (!r) throw new IslemHatasi("Revizyon bulunamadı.", "BULUNAMADI");
  return r;
}

function duzenlenebilir(r: { durum: string; revizyonNo: number }) {
  if (r.durum === "ONAYLANDI" || r.durum === "ONAYDA")
    throw new IslemHatasi(`Rev-${r.revizyonNo} ${r.durum === "ONAYLANDI" ? "onaylanmış" : "onayda"}; değişiklik için yeni revizyon oluşturun.`);
}

export async function kesifOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("kesif:yonet", { projeId });
    const v = z.object({ ad: metin("Keşif adı"), aciklama: opsMetin }).parse(formNesnesi(fd));
    const k = await prisma.kesif.create({
      data: { projeId, ad: v.ad, aciklama: v.aciklama ?? null, revizyonlar: { create: { revizyonNo: 0, aciklama: "İlk keşif" } } },
    });
    await auditLog({ userId: u.id, varlik: "Kesif", varlikId: k.id, islem: "CREATE", sonraki: k });
    hedef = yol(projeId, k.id);
  });
  if (hedef) redirect(hedef);
  return r;
}

/** Yeni revizyon: kaynak revizyonun tüm kalemleri (ağaç yapısıyla) kopyalanır */
export async function revizyonOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const kaynak = await revizyonGetir(uuid.parse(fd.get("kaynakRevizyonId")));
    const u = await islemYetkisi("kesif:yonet", { projeId: kaynak.kesif.projeId });
    const aciklama = fd.get("aciklama")?.toString().trim() || null;
    const yeni = await prisma.$transaction(async (tx) => {
      const son = await tx.kesifRevizyonu.aggregate({ where: { kesifId: kaynak.kesifId }, _max: { revizyonNo: true } });
      const rev = await tx.kesifRevizyonu.create({
        data: { kesifId: kaynak.kesifId, revizyonNo: (son._max.revizyonNo ?? 0) + 1, aciklama },
      });
      const kalemler = await tx.kesifKalemi.findMany({ where: { revizyonId: kaynak.id } });
      const idMap = new Map(kalemler.map((k) => [k.id, crypto.randomUUID()]));
      if (kalemler.length)
        await tx.kesifKalemi.createMany({
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          data: kalemler.map(({ id, revizyonId: _r, ...k }) => ({
            ...k,
            id: idMap.get(id)!,
            revizyonId: rev.id,
            parentId: k.parentId ? idMap.get(k.parentId) ?? null : null,
            oncekiKalemId: id,
          })),
        });
      return rev;
    });
    await auditLog({ userId: u.id, varlik: "KesifRevizyonu", varlikId: yeni.id, islem: "CREATE", sonraki: { ...yeni, kaynak: kaynak.id } });
    hedef = `${yol(kaynak.kesif.projeId, kaynak.kesifId)}?rev=${yeni.id}`;
  });
  if (hedef) redirect(hedef);
  return r;
}

/**
 * Faz 1: yetkili kişi doğrudan onaylar ve geçerli bütçe yapar.
 * Faz 5'te bu adım Onay Rotası'na (OnayTalebi) bağlanacak.
 */
export async function revizyonOnayla(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const rev = await revizyonGetir(uuid.parse(fd.get("revizyonId")));
    const u = await islemYetkisi("kesif:onayla", { projeId: rev.kesif.projeId });
    const kalemSayisi = await prisma.kesifKalemi.count({ where: { revizyonId: rev.id, grup: false } });
    if (kalemSayisi === 0) throw new IslemHatasi("Boş revizyon onaylanamaz.");
    await prisma.$transaction([
      prisma.kesifRevizyonu.updateMany({ where: { kesifId: rev.kesifId }, data: { gecerliButce: false } }),
      prisma.kesifRevizyonu.update({ where: { id: rev.id }, data: { durum: "ONAYLANDI", gecerliButce: true, onaylanmaTarihi: new Date() } }),
    ]);
    await auditLog({ userId: u.id, varlik: "KesifRevizyonu", varlikId: rev.id, islem: "APPROVE" });
    revalidatePath(yol(rev.kesif.projeId, rev.kesifId));
    return `Rev-${rev.revizyonNo} onaylandı ve geçerli bütçe olarak ayarlandı.`;
  });
}

const kalemSema = z.object({
  revizyonId: uuid,
  parentId: opsUuid,
  pozId: opsUuid,
  pozNo: opsMetin,
  tanim: opsMetin,
  kutuphaneId: opsUuid,
  birim: z.nativeEnum(Birim, { errorMap: () => ({ message: "Birim seçin." }) }).optional(),
  grup: onayKutusu,
  miktar: opsSayi({ min: 0 }),
  birimFiyat: opsSayi({ min: 0 }),
  malzemeBirimFiyat: opsSayi({ min: 0 }),
  iscilikBirimFiyat: opsSayi({ min: 0 }),
  taseronBirimFiyat: opsSayi({ min: 0 }),
  makineBirimFiyat: opsSayi({ min: 0 }),
});

export async function kalemKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = kalemSema.parse(o);
    const rev = await revizyonGetir(v.revizyonId);
    const u = await islemYetkisi("kesif:yonet", { projeId: rev.kesif.projeId });
    duzenlenebilir(rev);

    let data: Omit<Prisma.KesifKalemiUncheckedCreateInput, "siraNo">;
    if (v.grup) {
      if (!v.tanim) throw new IslemHatasi("Grup başlığı girin.");
      data = { revizyonId: rev.id, parentId: v.parentId ?? null, grup: true, tanim: v.tanim, birim: "GOTURU", miktar: 0, birimFiyat: 0, tutar: 0 };
    } else {
      let pozNo = v.pozNo ?? null;
      let tanim = v.tanim;
      let birim = v.birim;
      let fiyatlar = { birimFiyat: v.birimFiyat, malzeme: v.malzemeBirimFiyat, iscilik: v.iscilikBirimFiyat, taseron: v.taseronBirimFiyat, makine: v.makineBirimFiyat };
      // Poz no yazıldıysa kütüphaneden bul (seçili kütüphane öncelikli)
      const poz = v.pozId
        ? await prisma.poz.findUnique({ where: { id: v.pozId } })
        : pozNo
          ? await prisma.poz.findFirst({ where: { pozNo, aktif: true, ...(v.kutuphaneId ? { kutuphaneId: v.kutuphaneId } : {}) }, orderBy: { updatedAt: "desc" } })
          : null;
      if (poz) {
        pozNo = poz.pozNo;
        tanim ??= poz.tanim;
        birim ??= poz.birim;
        if (!v.birimFiyat && !v.malzemeBirimFiyat && !v.iscilikBirimFiyat && !v.taseronBirimFiyat && !v.makineBirimFiyat)
          fiyatlar = { birimFiyat: poz.birimFiyat.toString(), malzeme: poz.malzemeFiyat.toString(), iscilik: poz.iscilikFiyat.toString(), taseron: poz.taseronFiyat.toString(), makine: poz.makineFiyat.toString() };
      }
      if (!tanim) throw new IslemHatasi(pozNo ? `"${pozNo}" kütüphanede bulunamadı; tanım ve birim girin.` : "Tanım girin veya poz no seçin.");
      if (!birim) throw new IslemHatasi("Birim seçin.");
      if (!v.miktar) throw new IslemHatasi("Miktar girin.");
      const f = birimFiyatCoz(fiyatlar);
      const miktar = miktar3(v.miktar);
      data = {
        revizyonId: rev.id, parentId: v.parentId ?? null, grup: false, pozId: poz?.id ?? null, pozNo,
        tanim, birim, miktar,
        birimFiyat: f.birimFiyat, malzemeBirimFiyat: f.malzeme, iscilikBirimFiyat: f.iscilik, taseronBirimFiyat: f.taseron, makineBirimFiyat: f.makine,
        tutar: tutarHesapla(miktar, f.birimFiyat),
      };
    }
    if (data.parentId) {
      const p = await prisma.kesifKalemi.findUnique({ where: { id: data.parentId } });
      if (!p || p.revizyonId !== rev.id || !p.grup) throw new IslemHatasi("Üst kalem bir grup başlığı olmalı.");
      if (o.id && p.id === o.id) throw new IslemHatasi("Kalem kendi altına taşınamaz.");
    }

    if (o.id) {
      const onceki = await prisma.kesifKalemi.findUniqueOrThrow({ where: { id: o.id } });
      if (onceki.grup && !data.grup && (await prisma.kesifKalemi.count({ where: { parentId: o.id } })) > 0)
        throw new IslemHatasi("Alt kalemi olan grup normal kaleme çevrilemez.");
      const sonraki = await prisma.kesifKalemi.update({ where: { id: o.id }, data });
      await auditLog({ userId: u.id, varlik: "KesifKalemi", varlikId: o.id, islem: "UPDATE", onceki, sonraki });
    } else {
      const son = await prisma.kesifKalemi.aggregate({ where: { revizyonId: rev.id, parentId: data.parentId ?? null }, _max: { siraNo: true } });
      const yeni = await prisma.kesifKalemi.create({ data: { ...data, siraNo: (son._max.siraNo ?? 0) + 1 } });
      await auditLog({ userId: u.id, varlik: "KesifKalemi", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    }
    revalidatePath(yol(rev.kesif.projeId, rev.kesifId));
    return "Kalem kaydedildi.";
  });
}

export async function kalemSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const kalem = await prisma.kesifKalemi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const rev = await revizyonGetir(kalem.revizyonId);
    const u = await islemYetkisi("kesif:yonet", { projeId: rev.kesif.projeId });
    duzenlenebilir(rev);
    if ((await prisma.kesifKalemi.count({ where: { parentId: kalem.id } })) > 0) throw new IslemHatasi("Önce grubun alt kalemlerini silin veya taşıyın.");
    await prisma.kesifKalemi.delete({ where: { id: kalem.id } });
    await auditLog({ userId: u.id, varlik: "KesifKalemi", varlikId: kalem.id, islem: "DELETE", onceki: kalem });
    revalidatePath(yol(rev.kesif.projeId, rev.kesifId));
    return "Kalem silindi.";
  });
}

/** Aynı seviyede yukarı/aşağı taşı */
export async function kalemTasi(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const kalem = await prisma.kesifKalemi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const rev = await revizyonGetir(kalem.revizyonId);
    await islemYetkisi("kesif:yonet", { projeId: rev.kesif.projeId });
    duzenlenebilir(rev);
    const yukari = fd.get("yon") === "yukari";
    const komsu = await prisma.kesifKalemi.findFirst({
      where: { revizyonId: rev.id, parentId: kalem.parentId, siraNo: yukari ? { lt: kalem.siraNo } : { gt: kalem.siraNo } },
      orderBy: { siraNo: yukari ? "desc" : "asc" },
    });
    if (!komsu) return "Kalem zaten en uçta.";
    await prisma.$transaction([
      prisma.kesifKalemi.update({ where: { id: kalem.id }, data: { siraNo: komsu.siraNo } }),
      prisma.kesifKalemi.update({ where: { id: komsu.id }, data: { siraNo: kalem.siraNo } }),
    ]);
    revalidatePath(yol(rev.kesif.projeId, rev.kesifId));
    return "Sıra değişti.";
  });
}

