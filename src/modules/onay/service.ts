import "server-only";
import type { BelgeTipi, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, type SayiGirdi } from "@/lib/para";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { adminMi, IslemHatasi, projeRolId, projeYetkisiVar } from "@/modules/yetki/guard";

type Tx = Prisma.TransactionClient;

export const BELGE_TIPI_AD: Partial<Record<BelgeTipi, string>> = {
  SATIN_ALMA_TALEBI: "Satın alma talebi",
  SIPARIS: "Satın alma siparişi",
  SOZLESME: "Sözleşme",
  HAKEDIS: "Hakediş",
};

/** Belge için geçerli rota: önce projeye özel, sonra genel; tutar aralığına uyan, önceliği yüksek */
export async function rotaBul(tx: Tx, belgeTipi: BelgeTipi, projeId: string | null, tutar: SayiGirdi) {
  const rotalar = await tx.onayRotasi.findMany({
    where: { belgeTipi, aktif: true, OR: [{ projeId }, { projeId: null }] },
    include: { adimlar: { orderBy: { sira: "asc" }, include: { role: true, user: true } } },
    orderBy: [{ oncelik: "desc" }],
  });
  const t = d(tutar);
  const uyan = rotalar.filter((r) => r.adimlar.length > 0 && (!r.minTutar || t.gte(r.minTutar)) && (!r.maxTutar || t.lte(r.maxTutar)));
  return uyan.find((r) => r.projeId === projeId) ?? uyan.find((r) => r.projeId === null) ?? null;
}

/**
 * Onay sürecini başlatır. Kural yoksa belge otomatik onaylı sayılır ("OTOMATIK").
 */
export async function onayBaslat(tx: Tx, p: { belgeTipi: BelgeTipi; belgeId: string; projeId: string; tutar: SayiGirdi; ozet: string; baslatanId: string }) {
  const rota = await rotaBul(tx, p.belgeTipi, p.projeId, p.tutar);
  if (!rota) return { durum: "OTOMATIK" as const };
  await tx.onayTalebi.updateMany({ where: { belgeTipi: p.belgeTipi, belgeId: p.belgeId, durum: "ONAYDA" }, data: { durum: "IPTAL", tamamlanma: new Date() } });
  const t = await tx.onayTalebi.create({
    data: { belgeTipi: p.belgeTipi, belgeId: p.belgeId, rotaId: rota.id, projeId: p.projeId, ozet: p.ozet, tutar: d(p.tutar), mevcutSira: rota.adimlar[0].sira, baslatanId: p.baslatanId },
  });
  return { durum: "ONAYDA" as const, onayTalebi: t, ilkAdim: rota.adimlar[0] };
}

type AdimBilgisi = { roleId: string | null; userId: string | null };

/** Kullanıcı bu adımı onaylayabilir mi? (adımdaki kişi, projedeki rolü adımın rolü olan kişi veya admin) */
export function adimiOnaylayabilir(u: OturumKullanicisi, adim: AdimBilgisi, projeId: string | null): boolean {
  if (adminMi(u)) return true;
  if (adim.userId) return adim.userId === u.id;
  if (!adim.roleId) return false;
  if (projeId && !projeYetkisiVar(u, projeId, "proje:goruntule")) return false;
  return (projeId ? projeRolId(u, projeId) : u.role.id) === adim.roleId;
}

export async function onayTalebiDetay(belgeTipi: BelgeTipi, belgeId: string) {
  return prisma.onayTalebi.findMany({
    where: { belgeTipi, belgeId },
    include: {
      rota: { include: { adimlar: { orderBy: { sira: "asc" }, include: { role: true, user: true } } } },
      islemler: { include: { user: true }, orderBy: { zaman: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export type OnaySonucu = "ONAYLANDI" | "REDDEDILDI" | "SONRAKI_ADIM";

/**
 * Onay / ret kararı. Dönüş: belge tamamen onaylandı mı, reddedildi mi, sonraki adıma mı geçti.
 * Belgeye özel sonuç işlemleri (talep durumu, sipariş durumu) çağıranda yapılır.
 */
export async function kararVer(tx: Tx, u: OturumKullanicisi, onayTalebiId: string, karar: "ONAYLANDI" | "REDDEDILDI", aciklama: string | null) {
  const t = await tx.onayTalebi.findUnique({ where: { id: onayTalebiId }, include: { rota: { include: { adimlar: { orderBy: { sira: "asc" }, include: { role: true } } } } } });
  if (!t || t.durum !== "ONAYDA") throw new IslemHatasi("Bu onay talebi artık açık değil.");
  const adim = t.rota.adimlar.find((a) => a.sira === t.mevcutSira);
  if (!adim) throw new IslemHatasi("Onay adımı bulunamadı.");
  if (!adimiOnaylayabilir(u, adim, t.projeId)) throw new IslemHatasi(`Bu adımı yalnızca ${adim.role?.ad ?? "atanan kişi"} onaylayabilir.`, "YETKI");
  if (karar === "REDDEDILDI" && !aciklama) throw new IslemHatasi("Ret nedenini yazın.");
  const vekaleten = adminMi(u) && !(adim.roleId === u.role.id || adim.userId === u.id);
  await tx.onayIslemi.create({ data: { onayTalebiId: t.id, sira: adim.sira, userId: u.id, karar, aciklama: [vekaleten ? "(yönetici olarak)" : null, aciklama].filter(Boolean).join(" ") || null } });

  if (karar === "REDDEDILDI") {
    await tx.onayTalebi.update({ where: { id: t.id }, data: { durum: "REDDEDILDI", tamamlanma: new Date() } });
    return { sonuc: "REDDEDILDI" as OnaySonucu, onayTalebi: t };
  }
  const sonraki = t.rota.adimlar.find((a) => a.sira > adim.sira);
  const limitIcinde = adim.limitTutar !== null && t.tutar !== null && d(t.tutar).lte(adim.limitTutar);
  if (!sonraki || limitIcinde) {
    await tx.onayTalebi.update({ where: { id: t.id }, data: { durum: "ONAYLANDI", tamamlanma: new Date() } });
    return { sonuc: "ONAYLANDI" as OnaySonucu, onayTalebi: t };
  }
  await tx.onayTalebi.update({ where: { id: t.id }, data: { mevcutSira: sonraki.sira } });
  return { sonuc: "SONRAKI_ADIM" as OnaySonucu, onayTalebi: t, sonrakiAdim: sonraki };
}

/** Kullanıcının onayını bekleyen talepler */
export async function bekleyenOnaylar(u: OturumKullanicisi) {
  const acik = await prisma.onayTalebi.findMany({
    where: { durum: "ONAYDA" },
    include: { rota: { include: { adimlar: { include: { role: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  return acik
    .map((t) => ({ t, adim: t.rota.adimlar.find((a) => a.sira === t.mevcutSira) }))
    .filter((x) => x.adim && adimiOnaylayabilir(u, x.adim, x.t.projeId))
    .map((x) => ({ ...x.t, adim: x.adim! }));
}

/** "Kimde bekliyor" metni */
export function bekleyenKimde(adim?: { role: { ad: string } | null; user?: { adSoyad: string } | null } | null) {
  return adim?.user?.adSoyad ?? adim?.role?.ad ?? "—";
}
