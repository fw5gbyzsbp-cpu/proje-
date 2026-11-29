import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { lisansDurumu } from "@/modules/lisans/service";
import { sifreDogrula } from "./sifre";

export const OTURUM_COOKIE = "erp_oturum";
export const OTURUM_SURESI_SAAT = 12;
/** Bu süre boyunca hareket olmayan oturum sınırdan düşer */
export const BOSTA_DAKIKA = 30;
/** Lisans yokken yalnızca admin, tek oturumla girebilir (lisans yüklemek için) */
const LISANSSIZ_OTURUM = 1;
const OTURUM_KILIT_ANAHTARI = 7_340_001; // pg_advisory_xact_lock kimliği

const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");

export function aktifOturumKosulu(simdi = new Date()): Prisma.SessionWhereInput {
  return {
    revokedAt: null,
    sonaErme: { gt: simdi },
    sonAktivite: { gt: new Date(simdi.getTime() - BOSTA_DAKIKA * 60_000) },
  };
}

export type GirisSonucu =
  | { ok: true; token: string; sonaErme: Date }
  | { ok: false; hata: string; kod: "BILGI_HATALI" | "PASIF" | "LISANS" | "OTURUM_SINIRI" };

export async function girisYap(
  eposta: string,
  sifre: string,
  meta: { ip?: string | null; userAgent?: string | null },
): Promise<GirisSonucu> {
  const user = await prisma.user.findUnique({ where: { eposta: eposta.trim().toLowerCase() }, include: { role: true } });
  // Kullanıcı yoksa da hash doğrulaması yapılır (zamanlama saldırısına karşı)
  const sifreOk = await sifreDogrula(user?.sifreHash ?? "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", sifre);
  if (!user || !sifreOk) return { ok: false, kod: "BILGI_HATALI", hata: "E-posta veya şifre hatalı." };
  if (!user.aktif) return { ok: false, kod: "PASIF", hata: "Kullanıcı hesabı pasif. Yöneticinize başvurun." };

  const lisans = await lisansDurumu();
  const lisansVar = lisans.kod === "GECERLI" || lisans.kod === "SURESI_DOLMUS";
  if (!lisansVar && user.role.kod !== "ADMIN")
    return { ok: false, kod: "LISANS", hata: `Sisteme giriş yapılamıyor: ${lisans.mesaj} Yöneticinize başvurun.` };
  const limit = lisansVar && lisans.yuk ? lisans.yuk.maxEszamanliOturum : LISANSSIZ_OTURUM;

  const token = randomBytes(32).toString("base64url");
  const simdi = new Date();
  const sonaErme = new Date(simdi.getTime() + OTURUM_SURESI_SAAT * 3_600_000);

  const sonuc = await prisma.$transaction(async (tx) => {
    // Aynı anda gelen girişler sırayla sayılır → sınır asla aşılmaz
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${OTURUM_KILIT_ANAHTARI})`;
    const aktif = await tx.session.count({ where: aktifOturumKosulu(simdi) });
    if (aktif >= limit) return { sinir: true as const, aktif };
    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash: tokenHash(token),
        ipAdresi: meta.ip ?? null,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        sonaErme,
      },
    });
    await tx.user.update({ where: { id: user.id }, data: { sonGiris: simdi } });
    return { sinir: false as const };
  });

  if (sonuc.sinir) {
    await auditLog({ userId: user.id, varlik: "Session", varlikId: user.id, islem: "GIRIS_REDDEDILDI_OTURUM_SINIRI" });
    return {
      ok: false,
      kod: "OTURUM_SINIRI",
      hata: `Eş zamanlı oturum sınırına (${limit}) ulaşıldı. Bir kullanıcının çıkış yapmasını bekleyin veya yöneticinizden açık bir oturumu kapatmasını isteyin.`,
    };
  }
  await auditLog({ userId: user.id, varlik: "Session", varlikId: user.id, islem: "GIRIS" });
  return { ok: true, token, sonaErme };
}

export type OturumKullanicisi = NonNullable<Awaited<ReturnType<typeof mevcutKullaniciGetir>>>;

async function mevcutKullaniciGetir() {
  const token = (await cookies()).get(OTURUM_COOKIE)?.value;
  if (!token) return null;
  const simdi = new Date();
  const oturum = await prisma.session.findFirst({
    where: { tokenHash: tokenHash(token), ...aktifOturumKosulu(simdi) },
    include: { user: { include: { role: true, projeUyelikleri: { include: { role: true } } } } },
  });
  if (!oturum || !oturum.user.aktif) return null;
  // Aktiviteyi dakikada en fazla bir kez güncelle
  if (simdi.getTime() - oturum.sonAktivite.getTime() > 60_000) {
    await prisma.session.update({ where: { id: oturum.id }, data: { sonAktivite: simdi } });
  }
  return { ...oturum.user, oturumId: oturum.id };
}

/** İstek başına bir kez çalışır */
export const mevcutKullanici = cache(mevcutKullaniciGetir);

export async function cikisYap() {
  const jar = await cookies();
  const token = jar.get(OTURUM_COOKIE)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: tokenHash(token), revokedAt: null },
      data: { revokedAt: new Date(), revokeNedeni: "LOGOUT" },
    });
  }
  jar.delete(OTURUM_COOKIE);
}

export async function oturumKapat(oturumId: string, nedeni: "ADMIN" | "LIMIT" = "ADMIN") {
  await prisma.session.updateMany({ where: { id: oturumId, revokedAt: null }, data: { revokedAt: new Date(), revokeNedeni: nedeni } });
}

export async function kullaniciOturumlariniKapat(userId: string) {
  await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), revokeNedeni: "ADMIN" } });
}
