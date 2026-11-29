import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";

type Tx = Prisma.TransactionClient | PrismaClient;

function temizle(v: unknown): Prisma.InputJsonValue | undefined {
  if (v === undefined || v === null) return undefined;
  // Decimal, Date, BigInt → JSON uyumlu
  return JSON.parse(
    JSON.stringify(v, (k, val) => {
      if (k === "sifreHash" || k === "tokenHash") return undefined;
      return typeof val === "bigint" ? val.toString() : val;
    }),
  );
}

export async function auditLog(
  p: {
    userId?: string | null;
    varlik: string;
    varlikId: string;
    islem: string;
    onceki?: unknown;
    sonraki?: unknown;
  },
  tx: Tx = prisma,
) {
  await tx.auditLog.create({
    data: {
      userId: p.userId ?? null,
      varlik: p.varlik,
      varlikId: p.varlikId,
      islem: p.islem,
      onceki: temizle(p.onceki),
      sonraki: temizle(p.sonraki),
    },
  });
}
