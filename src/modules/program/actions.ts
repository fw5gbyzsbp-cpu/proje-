"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin, opsUuid, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { gunNo } from "./hesap";
import { gercekTarihleriGuncelle, programYenidenHesapla } from "./service";

const yol = (projeId: string) => `/projeler/${projeId}/is-programi`;
const tamSayi = (min: number, max: number) => sayi({ min, max }).transform((v) => Math.round(Number(v)));

async function aktiviteGetir(id: string) {
  const a = await prisma.aktivite.findUnique({ where: { id } });
  if (!a) throw new IslemHatasi("Aktivite bulunamadı.");
  return a;
}
const ozetMi = async (id: string) => (await prisma.aktivite.count({ where: { parentId: id } })) > 0;

export async function aktiviteKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const v = z.object({
      id: opsUuid, projeId: uuid, kod: metin("Kod"), ad: metin("Aktivite adı"), parentId: opsUuid, kesifKalemiId: opsUuid,
      planBaslangic: tarihSema, sureGun: tamSayi(1, 3650),
    }).parse(formNesnesi(fd));
    const u = await islemYetkisi("kesif:yonet", { projeId: v.projeId });
    const kod = v.kod.trim().toUpperCase();
    if (await prisma.aktivite.findFirst({ where: { projeId: v.projeId, kod, ...(v.id ? { id: { not: v.id } } : {}) } })) throw new IslemHatasi(`${kod} kodu bu projede kullanılıyor.`);
    if (v.parentId) {
      const p = await aktiviteGetir(v.parentId);
      if (p.projeId !== v.projeId) throw new IslemHatasi("Üst aktivite başka projede.");
      // Döngü: üst, kendisi veya alt aktivitesi olamaz
      for (let x: string | null = p.id; x; x = (await prisma.aktivite.findUnique({ where: { id: x }, select: { parentId: true } }))?.parentId ?? null) {
        if (x === v.id) throw new IslemHatasi("Aktivite kendi altına taşınamaz.");
      }
      const bagli = await prisma.aktiviteBagimliligi.count({ where: { OR: [{ oncekiId: p.id }, { sonrakiId: p.id }] } });
      const ilerleme = await prisma.ilerlemeKaydi.count({ where: { aktiviteId: p.id } });
      if (bagli || ilerleme) throw new IslemHatasi(`${p.kod} özet aktivite olacak; önce onun bağımlılıklarını ve ilerleme kayıtlarını kaldırın.`);
    }
    const data = { kod, ad: v.ad, parentId: v.parentId ?? null, kesifKalemiId: v.kesifKalemiId ?? null, planBaslangic: tarihDate(v.planBaslangic), sureGun: v.sureGun, planBitis: new Date(tarihDate(v.planBaslangic).getTime() + (v.sureGun - 1) * 86_400_000) };
    const a = await prisma.$transaction(async (tx) => {
      const son = await tx.aktivite.aggregate({ where: { projeId: v.projeId }, _max: { siraNo: true } });
      const a = v.id ? await tx.aktivite.update({ where: { id: v.id }, data }) : await tx.aktivite.create({ data: { ...data, projeId: v.projeId, siraNo: (son._max.siraNo ?? 0) + 1 } });
      await programYenidenHesapla(tx, v.projeId);
      await auditLog({ userId: u.id, varlik: "Aktivite", varlikId: a.id, islem: v.id ? "UPDATE" : "CREATE", sonraki: a }, tx);
      return a;
    });
    revalidatePath(yol(v.projeId));
    return `${a.kod} ${a.ad} kaydedildi.`;
  });
}

export async function aktiviteSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const a = await aktiviteGetir(uuid.parse(fd.get("id")));
    const u = await islemYetkisi("kesif:yonet", { projeId: a.projeId });
    if (await ozetMi(a.id)) throw new IslemHatasi("Alt aktivitesi olan özet silinemez; önce alt aktiviteleri silin veya taşıyın.");
    await prisma.$transaction(async (tx) => {
      await tx.aktivite.delete({ where: { id: a.id } });
      await programYenidenHesapla(tx, a.projeId);
      await auditLog({ userId: u.id, varlik: "Aktivite", varlikId: a.id, islem: "DELETE", onceki: a }, tx);
    });
    revalidatePath(yol(a.projeId));
    return `${a.kod} silindi.`;
  });
}

export async function bagEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const v = z.object({ oncekiId: uuid, sonrakiId: uuid, tip: z.enum(["FS", "SS", "FF", "SF"]), gecikmeGun: z.string().optional().transform((x) => (x ? Math.round(Number(x.replace(",", "."))) : 0)) }).parse(formNesnesi(fd));
    if (v.oncekiId === v.sonrakiId) throw new IslemHatasi("Aktivite kendisine bağlanamaz.");
    if (!Number.isFinite(v.gecikmeGun) || Math.abs(v.gecikmeGun) > 3650) throw new IslemHatasi("Gecikme gün sayısı geçersiz.");
    const [o, s] = await Promise.all([aktiviteGetir(v.oncekiId), aktiviteGetir(v.sonrakiId)]);
    if (o.projeId !== s.projeId) throw new IslemHatasi("Aktiviteler aynı projede olmalı.");
    const u = await islemYetkisi("kesif:yonet", { projeId: o.projeId });
    if ((await ozetMi(o.id)) || (await ozetMi(s.id))) throw new IslemHatasi("Bağımlılık özet aktiviteye değil, iş kalemlerine kurulur.");
    await prisma.$transaction(async (tx) => {
      await tx.aktiviteBagimliligi.upsert({ where: { oncekiId_sonrakiId: { oncekiId: o.id, sonrakiId: s.id } }, create: { oncekiId: o.id, sonrakiId: s.id, tip: v.tip, gecikmeGun: v.gecikmeGun }, update: { tip: v.tip, gecikmeGun: v.gecikmeGun } });
      await programYenidenHesapla(tx, o.projeId); // döngü varsa burada hata verir ve geri alınır
      await auditLog({ userId: u.id, varlik: "AktiviteBagimliligi", varlikId: s.id, islem: "UPSERT", sonraki: v }, tx);
    });
    revalidatePath(yol(o.projeId));
    const yeni = await aktiviteGetir(s.id);
    return `${o.kod} → ${s.kod} bağlandı. ${s.kod} başlangıcı: ${yeni.planBaslangic.toISOString().slice(0, 10).split("-").reverse().join(".")}.`;
  });
}

export async function bagSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const [oncekiId, sonrakiId] = String(fd.get("id") ?? "").split("|");
    const b = await prisma.aktiviteBagimliligi.findUnique({ where: { oncekiId_sonrakiId: { oncekiId: uuid.parse(oncekiId), sonrakiId: uuid.parse(sonrakiId) } }, include: { onceki: true } });
    if (!b) throw new IslemHatasi("Bağımlılık bulunamadı.");
    const u = await islemYetkisi("kesif:yonet", { projeId: b.onceki.projeId });
    await prisma.$transaction(async (tx) => {
      await tx.aktiviteBagimliligi.delete({ where: { oncekiId_sonrakiId: { oncekiId: b.oncekiId, sonrakiId: b.sonrakiId } } });
      await programYenidenHesapla(tx, b.onceki.projeId);
      await auditLog({ userId: u.id, varlik: "AktiviteBagimliligi", varlikId: b.sonrakiId, islem: "DELETE", onceki: b }, tx);
    });
    revalidatePath(yol(b.onceki.projeId));
    return "Bağımlılık kaldırıldı (tarihler korunur).";
  });
}

export async function ilerlemeGir(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const v = z.object({ aktiviteId: uuid, tarih: tarihSema, yuzde: sayi({ min: 0, max: 100 }), aciklama: opsMetin }).parse(formNesnesi(fd));
    const a = await aktiviteGetir(v.aktiviteId);
    const u = await islemYetkisi("saha:giris", { projeId: a.projeId });
    if (await ozetMi(a.id)) throw new IslemHatasi("Özet aktivitenin ilerlemesi alt işlerinden hesaplanır.");
    const t = tarihDate(v.tarih);
    if (gunNo(t) > gunNo(new Date())) throw new IslemHatasi("İleri tarihli ilerleme girilemez.");
    const once = await prisma.ilerlemeKaydi.findFirst({ where: { aktiviteId: a.id, tarih: { lt: t } }, orderBy: { tarih: "desc" } });
    if (once && Number(once.fizikselYuzde) > Number(v.yuzde)) throw new IslemHatasi(`${once.tarih.toISOString().slice(0, 10).split("-").reverse().join(".")} tarihinde %${Number(once.fizikselYuzde)} girilmiş; ilerleme geriye düşemez.`);
    const sonra = await prisma.ilerlemeKaydi.findFirst({ where: { aktiviteId: a.id, tarih: { gt: t } }, orderBy: { tarih: "asc" } });
    if (sonra && Number(sonra.fizikselYuzde) < Number(v.yuzde)) throw new IslemHatasi(`${sonra.tarih.toISOString().slice(0, 10).split("-").reverse().join(".")} tarihinde %${Number(sonra.fizikselYuzde)} girilmiş; daha önceki bir tarihe bundan yüksek yüzde girilemez.`);
    await prisma.$transaction(async (tx) => {
      await tx.ilerlemeKaydi.upsert({ where: { aktiviteId_tarih: { aktiviteId: a.id, tarih: t } }, create: { aktiviteId: a.id, tarih: t, fizikselYuzde: v.yuzde, aciklama: v.aciklama ?? null, olusturanId: u.id }, update: { fizikselYuzde: v.yuzde, aciklama: v.aciklama ?? null } });
      await gercekTarihleriGuncelle(tx, a.id);
      await auditLog({ userId: u.id, varlik: "IlerlemeKaydi", varlikId: a.id, islem: "UPSERT", sonraki: v }, tx);
    });
    revalidatePath(yol(a.projeId));
    return `${a.kod}: %${Number(v.yuzde).toLocaleString("tr-TR")} ilerleme kaydedildi.`;
  });
}

/** Keşif kalemine bağlı aktivitelerde ilerleme = imalat miktarı / keşif miktarı (bugün tarihiyle) */
export async function imalattanIlerleme(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("saha:giris", { projeId });
    const akt = await prisma.aktivite.findMany({ where: { projeId, kesifKalemiId: { not: null }, altAktiviteler: { none: {} } }, include: { kesifKalemi: true, ilerlemeler: { orderBy: { tarih: "desc" }, take: 1 } } });
    if (!akt.length) throw new IslemHatasi("Keşif kalemine bağlı aktivite yok.");
    const imalat = await prisma.imalatKaydi.groupBy({ by: ["kesifKalemiId"], where: { projeId, deletedAt: null, kesifKalemiId: { in: akt.map((a) => a.kesifKalemiId!) } }, _sum: { miktar: true } });
    const bugun = tarihDate(new Date().toISOString().slice(0, 10));
    let n = 0;
    await prisma.$transaction(async (tx) => {
      for (const a of akt) {
        const km = Number(a.kesifKalemi!.miktar);
        if (km <= 0) continue;
        const yapilan = Number(imalat.find((x) => x.kesifKalemiId === a.kesifKalemiId)?._sum.miktar ?? 0);
        const yuzde = Math.min(100, Math.round((yapilan / km) * 10000) / 100);
        const son = a.ilerlemeler[0];
        if (son && Number(son.fizikselYuzde) >= yuzde) continue; // geriye düşürmez
        await tx.ilerlemeKaydi.upsert({ where: { aktiviteId_tarih: { aktiviteId: a.id, tarih: bugun } }, create: { aktiviteId: a.id, tarih: bugun, fizikselYuzde: yuzde, aciklama: "İmalat kayıtlarından", olusturanId: u.id }, update: { fizikselYuzde: yuzde, aciklama: "İmalat kayıtlarından" } });
        await gercekTarihleriGuncelle(tx, a.id);
        n++;
      }
      await auditLog({ userId: u.id, varlik: "Aktivite", varlikId: projeId, islem: "IMALATTAN_ILERLEME", sonraki: { guncellenen: n } }, tx);
    });
    revalidatePath(yol(projeId));
    return n ? `${n} aktivitenin ilerlemesi imalat kayıtlarından güncellendi.` : "Güncellenecek ilerleme yok (imalat kayıtları son girişten fazla değil).";
  });
}
