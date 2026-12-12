"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, type EylemSonucu } from "@/lib/eylem";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { IslemHatasi } from "@/modules/yetki/guard";

/** Uygulama içi adres: "/" ile başlar, başka siteye ("//", "/\") gidemez */
const icAdres = z.string().trim().max(1000).regex(/^\/(?![/\\])/, "Geçersiz adres");

const sema = z.object({
  href: icAdres,
  baslik: z.string().trim().min(1).max(200),
  altBaslik: z.string().trim().max(300).optional(),
  ozet: z.array(z.string().trim().max(200)).max(12).default([]),
  not: z.string().trim().max(2000).optional(),
  alicilar: z.array(z.string().uuid()).min(1, "En az bir kişi seçin.").max(50),
});
export type RaporGonderGirdi = z.input<typeof sema>;

export interface Alici { id: string; adSoyad: string; rol: string; yonetici: boolean }

/** Yöneticiler önce: tüm projeleri görebilen / onay ve fiyat yetkisi olan roller */
export async function aliciListesi(): Promise<Alici[]> {
  const u = await mevcutKullanici();
  if (!u) return [];
  const l = await prisma.user.findMany({ where: { aktif: true, id: { not: u.id } }, select: { id: true, adSoyad: true, role: { select: { ad: true, kod: true, yetkiler: true } } }, orderBy: { adSoyad: "asc" } });
  return l
    .map((x) => ({ id: x.id, adSoyad: x.adSoyad, rol: x.role.ad, yonetici: x.role.kod === "ADMIN" || x.role.yetkiler.includes("proje:tumunu-gor") || x.role.yetkiler.includes("fiyat:goruntule") }))
    .sort((a, b) => Number(b.yonetici) - Number(a.yonetici) || a.adSoyad.localeCompare(b.adSoyad, "tr"));
}

export async function raporGonder(girdi: RaporGonderGirdi): Promise<EylemSonucu> {
  return eylem(async () => {
    const u = await mevcutKullanici();
    if (!u) throw new IslemHatasi("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.", "OTURUM");
    const v = sema.parse(girdi);
    const alicilar = await prisma.user.findMany({ where: { id: { in: v.alicilar }, aktif: true }, select: { id: true, adSoyad: true } });
    if (!alicilar.length) throw new IslemHatasi("Seçilen kişiler bulunamadı.");
    await prisma.raporGonderimi.createMany({
      data: alicilar.map((a) => ({ gonderenId: u.id, aliciId: a.id, baslik: v.baslik, altBaslik: v.altBaslik || null, href: v.href, ozet: v.ozet.filter(Boolean), not: v.not || null })),
    });
    await auditLog({ userId: u.id, varlik: "RaporGonderimi", varlikId: alicilar[0].id, islem: "CREATE", sonraki: { baslik: v.baslik, href: v.href, alicilar: alicilar.map((a) => a.adSoyad) } });
    revalidatePath("/raporlar");
    return `Gönderildi: ${alicilar.map((a) => a.adSoyad).join(", ")}`;
  });
}
