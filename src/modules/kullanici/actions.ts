"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, onayKutusu, opsMetin, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { sifreHashle, sifreKurallari } from "@/modules/auth/sifre";
import { kullaniciOturumlariniKapat, oturumKapat } from "@/modules/auth/oturum";
import { TUM_YETKILER, type Yetki } from "@/modules/yetki/katalog";
import { kullaniciKotasiKontrol } from "./service";

const kullaniciSema = z.object({
  adSoyad: metin("Ad soyad"),
  eposta: z.string().email("Geçerli bir e-posta girin.").transform((s) => s.toLowerCase()),
  telefon: opsMetin,
  roleId: uuid,
  sifre: opsMetin,
});

export async function kullaniciOlustur(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("kullanici:yonet");
    const v = kullaniciSema.parse(formNesnesi(fd));
    if (!v.sifre) throw new IslemHatasi("Şifre zorunlu.");
    const hata = sifreKurallari(v.sifre);
    if (hata) throw new IslemHatasi(hata);
    const sifreHash = await sifreHashle(v.sifre);
    const yeni = await prisma.$transaction(async (tx) => {
      await kullaniciKotasiKontrol(tx);
      return tx.user.create({ data: { adSoyad: v.adSoyad, eposta: v.eposta, telefon: v.telefon, roleId: v.roleId, sifreHash } });
    });
    await auditLog({ userId: u.id, varlik: "User", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    revalidatePath("/yonetim/kullanicilar");
    return `${yeni.adSoyad} eklendi.`;
  });
}

export async function kullaniciGuncelle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("kullanici:yonet");
    const o = formNesnesi(fd);
    const id = uuid.parse(o.id);
    const v = kullaniciSema.extend({ aktif: onayKutusu }).parse(o);
    const onceki = await prisma.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
    if (id === u.id && (!v.aktif || onceki.roleId !== v.roleId))
      throw new IslemHatasi("Kendi hesabınızı pasifleştiremez veya rolünü değiştiremezsiniz.");
    if (v.sifre) {
      const hata = sifreKurallari(v.sifre);
      if (hata) throw new IslemHatasi(hata);
    }
    const sifreHash = v.sifre ? await sifreHashle(v.sifre) : undefined;
    const sonraki = await prisma.$transaction(async (tx) => {
      if (v.aktif && !onceki.aktif) await kullaniciKotasiKontrol(tx, id);
      return tx.user.update({
        where: { id },
        data: { adSoyad: v.adSoyad, eposta: v.eposta, telefon: v.telefon ?? null, roleId: v.roleId, aktif: v.aktif, ...(sifreHash ? { sifreHash } : {}) },
      });
    });
    if (!v.aktif || sifreHash) await kullaniciOturumlariniKapat(id);
    await auditLog({ userId: u.id, varlik: "User", varlikId: id, islem: "UPDATE", onceki, sonraki });
    revalidatePath("/yonetim/kullanicilar");
    return "Kullanıcı güncellendi.";
  });
}

export async function oturumuKapat(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("oturum:yonet", { lisansHaric: true });
    const id = uuid.parse(fd.get("oturumId"));
    if (id === u.oturumId) throw new IslemHatasi("Kendi oturumunuzu buradan kapatamazsınız; çıkış yapın.");
    await oturumKapat(id, "ADMIN");
    await auditLog({ userId: u.id, varlik: "Session", varlikId: id, islem: "REVOKE" });
    revalidatePath("/yonetim/oturumlar");
    return "Oturum kapatıldı.";
  });
}

export async function rolKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("rol:yonet");
    const id = fd.get("id")?.toString() || null;
    const ad = metin("Rol adı").parse(fd.get("ad")?.toString().trim());
    const yetkiler = fd.getAll("yetki").map(String).filter((y): y is Yetki => (TUM_YETKILER as string[]).includes(y));
    if (id) {
      const onceki = await prisma.role.findUniqueOrThrow({ where: { id } });
      if (onceki.kod === "ADMIN") throw new IslemHatasi("Admin rolünün yetkileri değiştirilemez.");
      const sonraki = await prisma.role.update({ where: { id }, data: { ad, yetkiler } });
      await auditLog({ userId: u.id, varlik: "Role", varlikId: id, islem: "UPDATE", onceki, sonraki });
    } else {
      const kod = ad.toLocaleUpperCase("tr-TR").replace(/[^A-ZÇĞİÖŞÜ0-9]+/g, "_").replace(/^_|_$/g, "");
      const yeni = await prisma.role.create({ data: { kod: `OZEL_${kod}`, ad, yetkiler } });
      await auditLog({ userId: u.id, varlik: "Role", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    }
    revalidatePath("/yonetim/roller");
    return "Rol kaydedildi.";
  });
}
