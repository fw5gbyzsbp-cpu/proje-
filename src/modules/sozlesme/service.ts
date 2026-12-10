import "server-only";
import type { HakedisDurumu, MaliyetBileseni, Prisma, SozlesmeTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, kurus } from "@/lib/para";
import { IslemHatasi } from "@/modules/yetki/guard";
import { maliyetYaz } from "@/modules/saha/service";
import { hakedisHesapla } from "./hesap";

type Tx = Prisma.TransactionClient;

export const SOZLESME_TIPI: Record<SozlesmeTipi, { ad: string; kisa: string; aciklama: string }> = {
  ISVEREN: { ad: "İşveren sözleşmesi", kisa: "İşveren", aciklama: "Biz yükleniciyiz; işverene hakediş keseriz (gelir)." },
  TASERON: { ad: "Taşeron sözleşmesi", kisa: "Taşeron", aciklama: "Taşerona hakediş öderiz (gider)." },
  TEDARIK: { ad: "Tedarik sözleşmesi", kisa: "Tedarik", aciklama: "Çerçeve malzeme alımı." },
  EKIPMAN: { ad: "Ekipman kiralama", kisa: "Ekipman", aciklama: "İş makinesi / ekipman kiralama." },
  FINANSAL_KIRALAMA: { ad: "Finansal kiralama", kisa: "Leasing", aciklama: "Leasing sözleşmesi." },
  HIZMET: { ad: "Hizmet alımı", kisa: "Hizmet", aciklama: "Güvenlik, temizlik, danışmanlık vb." },
};

export const HAKEDIS_DURUM: Record<HakedisDurumu, { ad: string; renk: "gri" | "sari" | "yesil" | "mavi" | "kirmizi" }> = {
  TASLAK: { ad: "Taslak", renk: "gri" }, ONAYDA: { ad: "Onayda", renk: "sari" }, ONAYLANDI: { ad: "Onaylandı", renk: "yesil" },
  ODENDI: { ad: "Ödendi", renk: "mavi" }, REDDEDILDI: { ad: "Reddedildi", renk: "kirmizi" },
};

/** Gider sözleşmelerinde onaylı hakedişin maliyet bileşeni (işveren sözleşmesi gelirdir, maliyet yazılmaz) */
export const SOZLESME_BILESEN: Partial<Record<SozlesmeTipi, MaliyetBileseni>> = {
  TASERON: "TASERON", TEDARIK: "MALZEME", EKIPMAN: "MAKINE", FINANSAL_KIRALAMA: "MAKINE", HIZMET: "GENEL_GIDER",
};

/** SZ-2026-0001 */
export async function sozlesmeNo(tx: Tx) {
  const yil = new Date().getFullYear();
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${7_340_103})`;
  const kalip = `SZ-${yil}-`;
  const son = await tx.sozlesme.findFirst({ where: { no: { startsWith: kalip } }, orderBy: { no: "desc" }, select: { no: true } });
  return `${kalip}${String(son ? Number(son.no.slice(kalip.length)) + 1 : 1).padStart(4, "0")}`;
}

/**
 * İlk sözleşme bedeli = zeyilname dışı kalemler toplamı (kalem yoksa girilen götürü bedel esas).
 * Güncel bedel = ilk bedel + zeyilnamelerin bedel farkları.
 */
export async function bedelGuncelle(tx: Tx, sozlesmeId: string) {
  const s = await tx.sozlesme.findUniqueOrThrow({ where: { id: sozlesmeId }, include: { kalemler: { where: { zeyilnameId: null } } } });
  if (s.kalemler.length === 0) return s.sozlesmeBedeli;
  const bedel = s.kalemler.reduce((t, k) => t.add(k.tutar), d(0));
  await tx.sozlesme.update({ where: { id: sozlesmeId }, data: { sozlesmeBedeli: kurus(bedel) } });
  return bedel;
}

export async function sozlesmeKilitliMi(sozlesmeId: string) {
  const s = await prisma.sozlesme.findUniqueOrThrow({ where: { id: sozlesmeId } });
  return s.durum !== "TASLAK";
}

/** Sözleşmenin avans bakiyesi: verilen/alınan avans − onaylı/taslak tüm hakedişlerdeki avans mahsubu (hariç: verilen hakediş) */
export async function avansBakiyesi(tx: Tx | typeof prisma, sozlesmeId: string, haricHakedisId?: string) {
  const [avans, mahsup] = await Promise.all([
    tx.avans.aggregate({ where: { sozlesmeId }, _sum: { tutar: true } }),
    tx.hakedisKesinti.aggregate({ where: { tip: "AVANS_MAHSUBU", hakedis: { sozlesmeId, durum: { not: "REDDEDILDI" }, ...(haricHakedisId ? { id: { not: haricHakedisId } } : {}) } }, _sum: { tutar: true } }),
  ]);
  return d(avans._sum.tutar ?? 0).sub(d(mahsup._sum.tutar ?? 0));
}

/** Kalem başına yeşil defterden kümülatif miktar (verilen tarihe kadar) */
export async function metrajToplamlari(tx: Tx | typeof prisma, sozlesmeId: string, bitis?: Date) {
  const g = await tx.yesilDefterKaydi.groupBy({
    by: ["sozlesmeKalemiId"],
    where: { sozlesmeKalemi: { sozlesmeId }, ...(bitis ? { tarih: { lte: bitis } } : {}) },
    _sum: { miktar: true },
  });
  return new Map(g.map((x) => [x.sozlesmeKalemiId, d(x._sum.miktar ?? 0)]));
}

/**
 * Hakediş hesabını (yeniden) yapar ve kaydeder. Elle girilmiş kümülatif miktarlar (manuel) korunur.
 * TASLAK hakedişte her değişiklikten sonra çağrılır.
 */
export async function hakedisYenidenHesapla(tx: Tx, hakedisId: string, elle?: Map<string, string>) {
  const h = await tx.hakedis.findUniqueOrThrow({
    where: { id: hakedisId },
    include: { sozlesme: { include: { kalemler: { orderBy: { siraNo: "asc" } } } }, kalemler: true, kesintiler: true, taseronIscilikPuantajlari: true, taseronKesintileri: true, malzemeMutabakatlari: { include: { kalemler: true } } },
  });
  const s = h.sozlesme;
  const onceki = await tx.hakedis.findFirst({ where: { sozlesmeId: s.id, no: { lt: h.no }, durum: { not: "REDDEDILDI" } }, orderBy: { no: "desc" }, include: { kalemler: true } });
  const oncekiMiktar = new Map((onceki?.kalemler ?? []).map((k) => [k.sozlesmeKalemiId, d(k.kumulatifMiktar)]));
  const metraj = await metrajToplamlari(tx, s.id, h.donemBitis);
  const mevcut = new Map(h.kalemler.map((k) => [k.sozlesmeKalemiId, k]));

  const kalemGirdi = s.kalemler.map((k) => {
    const onc = oncekiMiktar.get(k.id) ?? d(0);
    const manuel = elle?.get(k.id);
    // Öncelik: bu çağrıda elle girilen → daha önce elle düzeltilmiş (metrajdan farklı) → yeşil defter
    const eski = mevcut.get(k.id);
    const metrajKum = Decimal_max(metraj.get(k.id) ?? d(0), onc);
    let kum = metrajKum;
    if (manuel !== undefined) kum = d(manuel);
    else if (eski && eski.elleDuzeltildi) kum = d(eski.kumulatifMiktar);
    return { sozlesmeKalemiId: k.id, birimFiyat: k.birimFiyat, oncekiMiktar: onc, kumulatifMiktar: kum, elle: manuel !== undefined ? !d(manuel).eq(metrajKum) : !!eski?.elleDuzeltildi };
  });
  for (const k of kalemGirdi) {
    if (d(k.kumulatifMiktar).lt(k.oncekiMiktar)) throw new IslemHatasi("Kümülatif miktar önceki hakedişteki miktardan az olamaz.");
  }

  const ekIs = h.taseronIscilikPuantajlari.filter((p) => !p.deletedAt).reduce((t, p) => t.add(p.tutar), d(0));
  const oncekiToplam = onceki ? d(onceki.kumulatifIsTutari) : d(0);
  const oncekiEk = onceki ? d(onceki.kumulatifIsTutari).sub(onceki.kalemler.reduce((t, k) => t.add(k.kumulatifTutar), d(0))) : d(0);
  const elleKesinti = h.kesintiler.filter((k) => k.elle);
  const elleToplam = elleKesinti.reduce((t, k) => t.add(k.tutar), d(0));
  const taseronKesinti = h.taseronKesintileri.filter((k) => !k.deletedAt).map((k) => ({ tip: "MALZEME_BEDELI" as const, aciklama: `Taşeron kesintisi: ${k.aciklama}`, tutar: k.tutar }));
  for (const m of h.malzemeMutabakatlari) {
    const t = m.kalemler.reduce((x, k) => x.add(k.kesintiTutari), d(0));
    if (t.gt(0)) taseronKesinti.push({ tip: "MALZEME_BEDELI", aciklama: `Malzeme mutabakatı (${m.donemBit.toISOString().slice(0, 10).split("-").reverse().join(".")} itibarıyla fazla kullanım)`, tutar: t });
  }

  const r = hakedisHesapla({
    kalemler: kalemGirdi, ekIsTutari: ekIs, oncekiKumulatifIsTutari: oncekiToplam, oncekiEkIsTutari: oncekiEk, fiyatFarki: h.fiyatFarki,
    kdvOrani: s.kdvOrani, teminatOrani: s.teminatOrani, avansMahsupOrani: s.avansMahsupOrani, stopajOrani: s.stopajOrani, tevkifat: s.tevkifatOrani,
    avansBakiyesi: await avansBakiyesi(tx, s.id, h.id), digerKesintiler: taseronKesinti,
  });

  await tx.hakedisKalemi.deleteMany({ where: { hakedisId: h.id } });
  await tx.hakedisKalemi.createMany({
    data: r.kalemler.map((k, i) => ({ hakedisId: h.id, ...k, elleDuzeltildi: kalemGirdi[i].elle })),
  });
  await tx.hakedisKesinti.deleteMany({ where: { hakedisId: h.id, elle: false } });
  if (r.kesintiler.length) await tx.hakedisKesinti.createMany({ data: r.kesintiler.map((k) => ({ hakedisId: h.id, tip: k.tip, aciklama: k.aciklama, oran: k.oran, tutar: k.tutar, elle: false })) });
  return tx.hakedis.update({
    where: { id: h.id },
    data: {
      kumulatifIsTutari: r.kumulatifIsTutari, oncekiIsTutari: r.oncekiIsTutari, buDonemIsTutari: r.buDonemIsTutari, ekIsTutari: r.ekIs,
      kdvTutari: r.kdvTutari, toplamKesinti: r.toplamKesinti.add(elleToplam), odenecekNetTutar: r.odenecekNetTutar.sub(elleToplam),
    },
  });
}

function Decimal_max(a: ReturnType<typeof d>, b: ReturnType<typeof d>) {
  return a.gt(b) ? a : b;
}

/** Sözleşme özet rakamları (liste ve detay) */
export async function sozlesmeOzetleri(sozlesmeIdleri: string[]) {
  if (!sozlesmeIdleri.length) return new Map<string, { hakedisToplam: ReturnType<typeof d>; odenen: ReturnType<typeof d>; sonHakedisNo: number; zeyilFark: ReturnType<typeof d> }>();
  const [hakedisler, zeyil] = await Promise.all([
    prisma.hakedis.findMany({ where: { sozlesmeId: { in: sozlesmeIdleri }, durum: { not: "REDDEDILDI" } }, select: { sozlesmeId: true, no: true, kumulatifIsTutari: true, odenecekNetTutar: true, durum: true }, orderBy: { no: "asc" } }),
    prisma.zeyilname.groupBy({ by: ["sozlesmeId"], where: { sozlesmeId: { in: sozlesmeIdleri } }, _sum: { bedelFarki: true } }),
  ]);
  const m = new Map<string, { hakedisToplam: ReturnType<typeof d>; odenen: ReturnType<typeof d>; sonHakedisNo: number; zeyilFark: ReturnType<typeof d> }>();
  for (const id of sozlesmeIdleri) {
    const hs = hakedisler.filter((h) => h.sozlesmeId === id);
    const son = hs.at(-1);
    m.set(id, {
      hakedisToplam: son ? d(son.kumulatifIsTutari) : d(0),
      odenen: hs.filter((h) => h.durum === "ODENDI").reduce((t, h) => t.add(h.odenecekNetTutar), d(0)),
      sonHakedisNo: son?.no ?? 0,
      zeyilFark: d(zeyil.find((z) => z.sozlesmeId === id)?._sum.bedelFarki ?? 0),
    });
  }
  return m;
}

/** Hakedişe dönem sonuna kadarki bağlanmamış yeşil defter, taşeron puantajı ve kesintilerini bağlar */
export async function hakedisBagla(tx: Tx, hakedisId: string) {
  const h = await tx.hakedis.findUniqueOrThrow({ where: { id: hakedisId }, include: { sozlesme: true } });
  const s = h.sozlesme;
  await tx.yesilDefterKaydi.updateMany({ where: { hakedisId: null, tarih: { lte: h.donemBitis }, sozlesmeKalemi: { sozlesmeId: s.id } }, data: { hakedisId } });
  if (s.tip === "TASERON") {
    await tx.taseronIscilikPuantaji.updateMany({ where: { hakedisId: null, deletedAt: null, projeId: s.projeId, taseronCariId: s.cariId, tarih: { lte: h.donemBitis } }, data: { hakedisId } });
    await tx.taseronKesintisi.updateMany({ where: { hakedisId: null, deletedAt: null, projeId: s.projeId, taseronCariId: s.cariId, tarih: { lte: h.donemBitis }, OR: [{ sozlesmeId: s.id }, { sozlesmeId: null }] }, data: { hakedisId } });
  }
}

/** Hakedişin bağlarını çözer (silme öncesi) */
export async function hakedisBaglariCoz(tx: Tx, hakedisId: string) {
  await tx.yesilDefterKaydi.updateMany({ where: { hakedisId }, data: { hakedisId: null } });
  await tx.taseronIscilikPuantaji.updateMany({ where: { hakedisId }, data: { hakedisId: null } });
  await tx.taseronKesintisi.updateMany({ where: { hakedisId }, data: { hakedisId: null } });
  await tx.malzemeMutabakati.updateMany({ where: { hakedisId }, data: { hakedisId: null, durum: "TASLAK" } });
}

/** Onaylanan hakediş: gider sözleşmesinde bu dönem kalem işi + fiyat farkı maliyete yazılır (ek iş puantajı zaten yazılı) */
export async function hakedisOnaylandi(tx: Tx, hakedisId: string) {
  const h = await tx.hakedis.update({ where: { id: hakedisId }, data: { durum: "ONAYLANDI" }, include: { sozlesme: { include: { cari: true } }, kalemler: true } });
  const bilesen = SOZLESME_BILESEN[h.sozlesme.tip];
  if (bilesen) {
    const tutar = h.kalemler.reduce((t, k) => t.add(k.buDonemTutar), d(0)).add(h.fiyatFarki);
    await maliyetYaz(tx, { projeId: h.sozlesme.projeId, kaynakTipi: "HAKEDIS", kaynakId: h.id, bilesen, tarih: h.donemBitis, tutar: kurus(tutar), aciklama: `${h.sozlesme.no} ${h.no}. hakediş · ${h.sozlesme.cari.unvan}` });
  }
  return h;
}

/** Onay motorundan gelen sözleşme/hakediş kararını belgeye işler */
export async function sozlesmeOnayKarari(tx: Tx, belgeTipi: "SOZLESME" | "HAKEDIS", belgeId: string, sonuc: "ONAYLANDI" | "REDDEDILDI" | "SONRAKI_ADIM") {
  if (belgeTipi === "SOZLESME") {
    const s = await tx.sozlesme.findUniqueOrThrow({ where: { id: belgeId } });
    if (sonuc === "ONAYLANDI") await tx.sozlesme.update({ where: { id: s.id }, data: { durum: "ONAYLANDI" } });
    if (sonuc === "REDDEDILDI") await tx.sozlesme.update({ where: { id: s.id }, data: { durum: "REDDEDILDI" } });
    return { yol: `/sozlesmeler/${s.id}`, mesaj: sonuc === "ONAYLANDI" ? `${s.no} onaylandı; yeşil defter ve hakediş girilebilir.` : sonuc === "REDDEDILDI" ? `${s.no} reddedildi.` : null };
  }
  const h = await tx.hakedis.findUniqueOrThrow({ where: { id: belgeId }, include: { sozlesme: true } });
  if (sonuc === "ONAYLANDI") await hakedisOnaylandi(tx, h.id);
  if (sonuc === "REDDEDILDI") await tx.hakedis.update({ where: { id: h.id }, data: { durum: "REDDEDILDI" } });
  return { yol: `/sozlesmeler/${h.sozlesmeId}/hakedis/${h.id}`, mesaj: sonuc === "ONAYLANDI" ? `${h.sozlesme.no} ${h.no}. hakediş onaylandı.` : sonuc === "REDDEDILDI" ? `${h.no}. hakediş reddedildi; düzeltip yeniden gönderilebilir.` : null };
}
