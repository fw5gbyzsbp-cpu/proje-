import "server-only";
import { prisma } from "@/lib/prisma";
import type { KesifSecenegi, PlanSecenegi } from "./TeklifFormu";

export async function teklifSecenekleri(projeId: string): Promise<{ kesifler: KesifSecenegi[]; planlar: PlanSecenegi[] }> {
  const [kesifler, planlar] = await Promise.all([
    prisma.kesif.findMany({ where: { projeId }, include: { revizyonlar: { orderBy: { revizyonNo: "desc" } } }, orderBy: { createdAt: "asc" } }),
    prisma.dolayliMaliyetPlani.findMany({ where: { projeId }, orderBy: { revizyonNo: "desc" } }),
  ]);
  return {
    kesifler: kesifler.map((k) => ({ id: k.id, ad: k.ad, revizyonlar: k.revizyonlar.map((r) => ({ id: r.id, revizyonNo: r.revizyonNo, asama: r.asama, durum: r.durum })) })),
    planlar: planlar.map((p) => ({ id: p.id, revizyonNo: p.revizyonNo, aciklama: p.aciklama })),
  };
}
