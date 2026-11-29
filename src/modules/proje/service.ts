import "server-only";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { erisilebilirProjeIdleri, projeSayfaYetkisi } from "@/modules/yetki/guard";
import type { Yetki } from "@/modules/yetki/katalog";

export async function erisilebilirProjeler(u: OturumKullanicisi) {
  const idler = erisilebilirProjeIdleri(u);
  return prisma.proje.findMany({
    where: { deletedAt: null, ...(idler === "TUMU" ? {} : { id: { in: idler } }) },
    include: { isveren: { select: { unvan: true } }, _count: { select: { uyeler: true, kesifler: true } } },
    orderBy: [{ durum: "asc" }, { createdAt: "desc" }],
  });
}

/** Proje sayfaları için: yetki kontrolü + proje */
export async function projeSayfasi(projeId: string, yetki: Yetki = "proje:goruntule") {
  const u = await projeSayfaYetkisi(projeId, yetki);
  const proje = await prisma.proje.findFirst({ where: { id: projeId, deletedAt: null }, include: { isveren: true } });
  if (!proje) notFound();
  return { u, proje };
}
