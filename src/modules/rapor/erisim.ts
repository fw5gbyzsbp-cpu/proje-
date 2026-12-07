import "server-only";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { RAPORLAR } from "./tanimlar";

/** Rapor erişimi: türün saha/satın alma yetkisi VEYA proje müdürü / genel müdür gibi fiyat ve proje görme yetkisi */
export function raporYetkisi(u: OturumKullanicisi, projeId: string, tur: string) {
  const t = RAPORLAR[tur];
  if (!t) return false;
  return projeYetkisiVar(u, projeId, t.yetki) || (projeYetkisiVar(u, projeId, "proje:goruntule") && projeYetkisiVar(u, projeId, "kesif:goruntule"));
}

export async function projeVeSirket(projeId: string) {
  const [proje, sirket] = await Promise.all([
    prisma.proje.findFirst({ where: { id: projeId, deletedAt: null }, include: { isveren: { select: { unvan: true } } } }),
    prisma.sirketAyarlari.findUnique({ where: { id: 1 } }),
  ]);
  if (!proje) notFound();
  return { proje, sirket };
}
