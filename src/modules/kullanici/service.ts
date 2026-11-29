import "server-only";
import { prisma } from "@/lib/prisma";
import { lisansDurumu } from "@/modules/lisans/service";
import { IslemHatasi } from "@/modules/yetki/guard";

const KULLANICI_KILIT = 7_340_002;

/** Aktif kullanıcı sayısı lisanstaki sınırı aşamaz. tx içinde çağrılır. */
export async function kullaniciKotasiKontrol(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  haricUserId?: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${KULLANICI_KILIT})`;
  const l = await lisansDurumu();
  const limit = l.yuk?.maxKullanici ?? 1;
  const aktif = await tx.user.count({ where: { aktif: true, ...(haricUserId ? { id: { not: haricUserId } } : {}) } });
  if (aktif >= limit)
    throw new IslemHatasi(`Lisans kullanıcı sınırına (${limit}) ulaşıldı. Yeni kullanıcı için önce bir kullanıcıyı pasifleştirin veya lisansı yükseltin.`);
}

export async function kullaniciOzeti() {
  const l = await lisansDurumu();
  const aktif = await prisma.user.count({ where: { aktif: true } });
  return { aktif, limit: l.yuk?.maxKullanici ?? 1 };
}
