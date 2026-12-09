"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { BelgeTuru, IzinTuru } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin, opsSayi, opsTarih, opsUuid, tarih, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { izinGunu } from "./hesap";
import { izinBakiyesi } from "./service";

const yenile = (personelId?: string) => {
  revalidatePath("/ik");
  if (personelId) revalidatePath(`/personel/${personelId}`);
};
const t = (x?: string) => (x ? tarihDate(x) : null);

const ozlukSema = z.object({
  id: uuid,
  dogumTarihi: opsTarih,
  adres: opsMetin,
  acilDurumKisi: opsMetin,
  acilDurumTelefon: opsMetin,
  orgBirimiId: opsUuid,
  yoneticiPersonelId: opsUuid,
  sgkGirisTarihi: opsTarih,
  sgkCikisTarihi: opsTarih,
  sgkCikisKodu: opsMetin,
});

export async function ozlukKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const v = ozlukSema.parse(formNesnesi(fd));
    if (v.yoneticiPersonelId === v.id) throw new IslemHatasi("Kişi kendi yöneticisi olamaz.");
    if (v.sgkGirisTarihi && v.sgkCikisTarihi && v.sgkCikisTarihi < v.sgkGirisTarihi) throw new IslemHatasi("SGK çıkışı, girişten önce olamaz.");
    if (v.sgkCikisTarihi && !v.sgkCikisKodu) throw new IslemHatasi("SGK çıkış kodunu girin (örn. 04 – işveren feshi).");
    const onceki = await prisma.personel.findUniqueOrThrow({ where: { id: v.id } });
    const sonraki = await prisma.personel.update({
      where: { id: v.id },
      data: {
        dogumTarihi: t(v.dogumTarihi), adres: v.adres ?? null, acilDurumKisi: v.acilDurumKisi ?? null, acilDurumTelefon: v.acilDurumTelefon ?? null,
        orgBirimiId: v.orgBirimiId ?? null, yoneticiPersonelId: v.yoneticiPersonelId ?? null,
        sgkGirisTarihi: t(v.sgkGirisTarihi), sgkCikisTarihi: t(v.sgkCikisTarihi), sgkCikisKodu: v.sgkCikisKodu ?? null,
        version: { increment: 1 },
      },
    });
    await auditLog({ userId: u.id, varlik: "Personel", varlikId: v.id, islem: "OZLUK", onceki, sonraki });
    yenile(v.id);
    return "Özlük bilgileri kaydedildi.";
  });
}

const belgeSema = z.object({
  personelId: uuid,
  tur: z.nativeEnum(BelgeTuru),
  ad: metin("Belge adı"),
  belgeNo: opsMetin,
  verilisTarihi: opsTarih,
  gecerlilikBitis: opsTarih,
});

export async function belgeEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const v = belgeSema.parse(formNesnesi(fd));
    if (v.verilisTarihi && v.gecerlilikBitis && v.gecerlilikBitis < v.verilisTarihi) throw new IslemHatasi("Geçerlilik bitişi veriliş tarihinden önce olamaz.");
    const b = await prisma.personelBelgesi.create({
      data: { personelId: v.personelId, tur: v.tur, ad: v.ad, belgeNo: v.belgeNo ?? null, verilisTarihi: t(v.verilisTarihi), gecerlilikBitis: t(v.gecerlilikBitis) },
    });
    await auditLog({ userId: u.id, varlik: "PersonelBelgesi", varlikId: b.id, islem: "CREATE", sonraki: b });
    yenile(v.personelId);
    return `${v.ad} eklendi.`;
  });
}

export async function belgeSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const id = uuid.parse(fd.get("id"));
    const b = await prisma.personelBelgesi.delete({ where: { id } });
    await auditLog({ userId: u.id, varlik: "PersonelBelgesi", varlikId: id, islem: "DELETE", onceki: b });
    yenile(b.personelId);
    return "Belge silindi.";
  });
}

const izinSema = z.object({
  personelId: uuid,
  tur: z.nativeEnum(IzinTuru),
  baslangic: tarih,
  bitis: tarih,
  gun: opsSayi({ min: 0.5, max: 365 }),
  aciklama: opsMetin,
});

export async function izinEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const v = izinSema.parse(formNesnesi(fd));
    const bas = tarihDate(v.baslangic), bit = tarihDate(v.bitis);
    if (bit < bas) throw new IslemHatasi("Bitiş, başlangıçtan önce olamaz.");
    const gun = v.gun ? Number(v.gun) : izinGunu(bas, bit);
    if (gun <= 0) throw new IslemHatasi("İzin günü sıfır (seçilen aralık yalnızca pazar). Gün sayısını elle girin.");
    const cakisan = await prisma.izinKaydi.findFirst({
      where: { personelId: v.personelId, durum: { in: ["TASLAK", "ONAYDA", "ONAYLANDI"] }, baslangic: { lte: bit }, bitis: { gte: bas } },
    });
    if (cakisan) throw new IslemHatasi(`Bu tarihlerde başka bir izin kaydı var (${cakisan.baslangic.toLocaleDateString("tr-TR", { timeZone: "UTC" })}).`);
    const i = await prisma.izinKaydi.create({
      data: { personelId: v.personelId, tur: v.tur, baslangic: bas, bitis: bit, gun, durum: "ONAYDA", aciklama: v.aciklama ?? null },
    });
    await auditLog({ userId: u.id, varlik: "IzinKaydi", varlikId: i.id, islem: "CREATE", sonraki: i });
    let uyari = "";
    if (v.tur === "YILLIK") {
      const b = await izinBakiyesi(v.personelId);
      if (b.kalan - b.bekleyen < 0) uyari = ` Dikkat: yıllık izin bakiyesi ${b.kalan - b.bekleyen} gün olacak (hak edilenden fazla).`;
    }
    yenile(v.personelId);
    return `${gun} günlük izin talebi oluşturuldu, onay bekliyor.${uyari}`;
  });
}

export async function izinKarar(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const id = uuid.parse(fd.get("id"));
    const karar = z.enum(["ONAYLA", "REDDET", "IPTAL", "SIL"]).parse(fd.get("karar"));
    const i = await prisma.izinKaydi.findUniqueOrThrow({ where: { id } });
    if (karar === "SIL") {
      if (i.durum === "ONAYLANDI") throw new IslemHatasi("Onaylı izin silinemez; önce iptal edin.");
      await prisma.izinKaydi.delete({ where: { id } });
    } else {
      const durum = karar === "ONAYLA" ? "ONAYLANDI" : karar === "REDDET" ? "REDDEDILDI" : "IPTAL";
      if (karar !== "IPTAL" && !["TASLAK", "ONAYDA"].includes(i.durum)) throw new IslemHatasi("Bu izin zaten sonuçlanmış.");
      if (karar === "IPTAL" && i.durum !== "ONAYLANDI") throw new IslemHatasi("Yalnızca onaylı izin iptal edilir.");
      await prisma.izinKaydi.update({ where: { id }, data: { durum } });
    }
    await auditLog({ userId: u.id, varlik: "IzinKaydi", varlikId: id, islem: `IZIN_${karar}`, onceki: i });
    yenile(i.personelId);
    return { ONAYLA: "İzin onaylandı.", REDDET: "İzin reddedildi.", IPTAL: "İzin iptal edildi.", SIL: "İzin talebi silindi." }[karar];
  });
}

export async function orgBirimiKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const v = z.object({ id: opsUuid, ad: metin("Birim adı"), parentId: opsUuid, projeId: opsUuid, yoneticiUserId: opsUuid }).parse(formNesnesi(fd));
    if (v.id && v.parentId) {
      // Döngü kontrolü: üst birim zinciri bu birime geri dönmemeli
      for (let p: string | null = v.parentId, n = 0; p && n < 50; n++) {
        if (p === v.id) throw new IslemHatasi("Birim kendi altına (veya alt birimine) bağlanamaz.");
        p = (await prisma.orgBirimi.findUnique({ where: { id: p }, select: { parentId: true } }))?.parentId ?? null;
      }
    }
    const data = { ad: v.ad, parentId: v.parentId ?? null, projeId: v.projeId ?? null, yoneticiUserId: v.yoneticiUserId ?? null };
    const b = v.id ? await prisma.orgBirimi.update({ where: { id: v.id }, data }) : await prisma.orgBirimi.create({ data });
    await auditLog({ userId: u.id, varlik: "OrgBirimi", varlikId: b.id, islem: v.id ? "UPDATE" : "CREATE", sonraki: b });
    yenile();
    return `${v.ad} kaydedildi.`;
  });
}

export async function orgBirimiSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const id = uuid.parse(fd.get("id"));
    const [alt, kisi] = await Promise.all([prisma.orgBirimi.count({ where: { parentId: id } }), prisma.personel.count({ where: { orgBirimiId: id, deletedAt: null } })]);
    if (alt || kisi) throw new IslemHatasi(`Birimde ${kisi} personel ve ${alt} alt birim var; önce taşıyın.`);
    const b = await prisma.orgBirimi.delete({ where: { id } });
    await auditLog({ userId: u.id, varlik: "OrgBirimi", varlikId: id, islem: "DELETE", onceki: b });
    yenile();
    return "Birim silindi.";
  });
}

export async function bordroAktarildi(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ik:yonet");
    const id = uuid.parse(fd.get("id"));
    const k = await prisma.aylikPuantajKapanisi.findUniqueOrThrow({ where: { id } });
    const deger = k.bordroyaAktarildi ? null : new Date();
    await prisma.aylikPuantajKapanisi.update({ where: { id }, data: { bordroyaAktarildi: deger } });
    await auditLog({ userId: u.id, varlik: "AylikPuantajKapanisi", varlikId: id, islem: deger ? "BORDRO_AKTARILDI" : "BORDRO_GERI_AL" });
    yenile();
    return deger ? `${k.ay}/${k.yil} bordroya aktarıldı olarak işaretlendi.` : "İşaret kaldırıldı.";
  });
}
