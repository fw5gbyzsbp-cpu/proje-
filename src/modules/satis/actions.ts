"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BolumDurumu, BolumTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { d, formatPara, kurus } from "@/lib/para";
import { metin, opsMetin, opsSayi, opsTarih, opsUuid, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { kdvHesapla, odemePlani } from "./hesap";
import { bolumDurumGuncelle, katSirasi, musteriKodu, satisDurumlari, satisNo } from "./service";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const yenile = () => revalidatePath("/satis", "layout");

async function bolumGetir(id: string) {
  const b = await prisma.bagimsizBolum.findUnique({ where: { id } });
  if (!b) throw new IslemHatasi("Bağımsız bölüm bulunamadı.");
  return b;
}
async function satisGetir(id: string) {
  const s = await prisma.bolumSatisi.findUnique({ where: { id }, include: { bolum: true } });
  if (!s) throw new IslemHatasi("Satış bulunamadı.");
  const u = await islemYetkisi("satis:yonet", { projeId: s.bolum.projeId });
  return { s, u };
}

// ---------- Bağımsız bölümler ----------

const bolumSema = z.object({
  blok: opsMetin, kat: metin("Kat"), no: metin("Bölüm no"), tip: z.nativeEnum(BolumTipi), odaSayisi: opsMetin,
  brutM2: sayi({ min: 1 }), netM2: opsSayi({ min: 0 }), cephe: opsMetin, listeFiyati: sayi({ min: 0 }), aciklama: opsMetin,
});
const bolumKodu = (blok: string | undefined, no: string) => (blok?.trim() ? `${blok.trim().toUpperCase()}-${no.trim()}` : no.trim()).toUpperCase();

export async function bolumKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = bolumSema.extend({ id: opsUuid, projeId: uuid, durum: z.nativeEnum(BolumDurumu).optional() }).parse(o);
    const u = await islemYetkisi("satis:yonet", { projeId: v.projeId });
    const kod = bolumKodu(v.blok, v.no);
    if (await prisma.bagimsizBolum.findFirst({ where: { projeId: v.projeId, kod, ...(v.id ? { id: { not: v.id } } : {}) } })) throw new IslemHatasi(`${kod} bu projede zaten var.`);
    const data = {
      kod, blok: v.blok?.trim().toUpperCase() || null, kat: v.kat.trim(), katSira: katSirasi(v.kat), no: v.no.trim(), tip: v.tip, odaSayisi: v.odaSayisi || null,
      brutM2: v.brutM2, netM2: v.netM2 ?? null, cephe: v.cephe || null, listeFiyati: kurus(v.listeFiyati), aciklama: v.aciklama || null,
    };
    let b;
    if (v.id) {
      const once = await bolumGetir(v.id);
      const satista = once.durum === "SATILDI" || once.durum === "REZERVE";
      if (v.durum && v.durum !== once.durum && (satista || v.durum === "SATILDI" || v.durum === "REZERVE")) throw new IslemHatasi("Satıldı / rezerve durumu satış kaydından gelir; elle değiştirilemez.");
      b = await prisma.bagimsizBolum.update({ where: { id: v.id }, data: { ...data, ...(v.durum && !satista ? { durum: v.durum } : {}) } });
    } else {
      b = await prisma.bagimsizBolum.create({ data: { ...data, projeId: v.projeId, durum: v.durum === "ARSA_SAHIBI" || v.durum === "SATIS_DISI" ? v.durum : "SATISTA" } });
    }
    await auditLog({ userId: u.id, varlik: "BagimsizBolum", varlikId: b.id, islem: v.id ? "UPDATE" : "CREATE", sonraki: b });
    yenile();
    return `${b.kod} kaydedildi.`;
  });
}

/** Blok için katlar × kat başına bölüm: numara binada sıralı; kat başına fiyat artışı uygulanabilir */
export async function bolumTopluOlustur(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const tam = (min: number, max: number) => sayi({ min, max }).transform((x) => Math.round(Number(x)));
    const v = z.object({
      projeId: uuid, blok: opsMetin, katBas: tam(-5, 80), katBit: tam(-5, 80), katBasina: tam(1, 40), tip: z.nativeEnum(BolumTipi),
      odaSayisi: opsMetin, brutM2: sayi({ min: 1 }), listeFiyati: sayi({ min: 0 }), katArtis: opsSayi({ min: 0, max: 50 }), baslangicNo: z.string().optional(),
    }).parse(formNesnesi(fd));
    const u = await islemYetkisi("satis:yonet", { projeId: v.projeId });
    if (v.katBit < v.katBas) throw new IslemHatasi("Son kat ilk kattan küçük olamaz.");
    const adet = (v.katBit - v.katBas + 1) * v.katBasina;
    if (adet > 500) throw new IslemHatasi("Tek seferde en fazla 500 bölüm oluşturulur.");
    const blok = v.blok?.trim().toUpperCase() || null;
    const mevcut = await prisma.bagimsizBolum.findMany({ where: { projeId: v.projeId, blok }, select: { kod: true } });
    let no = Math.max(1, Math.round(Number(v.baslangicNo || 1)));
    const katAd = (k: number) => (k < 0 ? `Bodrum ${-k}` : k === 0 ? "Zemin" : String(k));
    const yeni = [];
    for (let k = v.katBas; k <= v.katBit; k++) {
      const fiyat = kurus(d(v.listeFiyati).mul(d(1).add(d(v.katArtis ?? 0).div(100).mul(Math.max(0, k - Math.max(0, v.katBas))))));
      for (let i = 0; i < v.katBasina; i++, no++) {
        const kod = bolumKodu(blok ?? undefined, String(no));
        if (mevcut.some((m) => m.kod === kod)) throw new IslemHatasi(`${kod} zaten var; başlangıç numarasını değiştirin.`);
        yeni.push({ projeId: v.projeId, kod, blok, kat: katAd(k), katSira: k, no: String(no), tip: v.tip, odaSayisi: v.odaSayisi || null, brutM2: v.brutM2, listeFiyati: fiyat });
      }
    }
    await prisma.bagimsizBolum.createMany({ data: yeni });
    await auditLog({ userId: u.id, varlik: "BagimsizBolum", varlikId: v.projeId, islem: "TOPLU_OLUSTUR", sonraki: { blok, adet } });
    yenile();
    return `${adet} bölüm oluşturuldu (${yeni[0].kod} – ${yeni.at(-1)!.kod}).`;
  });
}

export async function bolumSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const b = await bolumGetir(uuid.parse(fd.get("id")));
    const u = await islemYetkisi("satis:yonet", { projeId: b.projeId });
    if (await prisma.bolumSatisi.count({ where: { bolumId: b.id } })) throw new IslemHatasi("Satış geçmişi olan bölüm silinemez; 'Satış dışı' yapın.");
    await prisma.bagimsizBolum.delete({ where: { id: b.id } });
    await auditLog({ userId: u.id, varlik: "BagimsizBolum", varlikId: b.id, islem: "DELETE", onceki: b });
    yenile();
    return `${b.kod} silindi.`;
  });
}

// ---------- Satış / rezervasyon ----------

const planSema = {
  pesinat: opsSayi({ min: 0 }), pesinatTarihi: opsTarih, taksitSayisi: z.string().optional().transform((x) => Math.round(Number(x || 0))),
  ilkVade: opsTarih, periyotAy: z.string().optional().transform((x) => Math.max(1, Math.round(Number(x || 1)))),
  araTutar: opsSayi({ min: 0 }), araTarih: opsTarih, krediTutar: opsSayi({ min: 0 }), krediTarih: opsTarih,
};
type PlanV = { pesinat?: string; pesinatTarihi?: string; taksitSayisi: number; ilkVade?: string; periyotAy: number; araTutar?: string; araTarih?: string; krediTutar?: string; krediTarih?: string };

function planUret(toplam: ReturnType<typeof d>, v: PlanV, varsayilanTarih: Date) {
  if (v.taksitSayisi < 0 || v.taksitSayisi > 240) throw new IslemHatasi("Taksit sayısı 0–240 arası olmalı.");
  if (d(v.araTutar ?? 0).gt(0) && !v.araTarih) throw new IslemHatasi("Ara ödeme tarihi girin.");
  if (d(v.krediTutar ?? 0).gt(0) && !v.krediTarih) throw new IslemHatasi("Kredi ödeme tarihi girin.");
  try {
    return odemePlani({
      toplam, pesinat: v.pesinat ?? 0, pesinatTarihi: v.pesinatTarihi ? tarihDate(v.pesinatTarihi) : varsayilanTarih,
      taksitSayisi: v.taksitSayisi, ilkVade: v.ilkVade ? tarihDate(v.ilkVade) : varsayilanTarih, periyotAy: v.periyotAy,
      araOdemeler: v.araTutar && v.araTarih ? [{ tarih: tarihDate(v.araTarih), tutar: v.araTutar }] : [],
      kredi: v.krediTutar && v.krediTarih ? { tarih: tarihDate(v.krediTarih), tutar: v.krediTutar } : null,
    });
  } catch (e) {
    throw new IslemHatasi((e as Error).message);
  }
}
async function taksitYaz(tx: Tx, satisId: string, plan: ReturnType<typeof odemePlani>) {
  await tx.satisTaksiti.deleteMany({ where: { satisId } });
  await tx.satisTaksiti.createMany({ data: plan.map((p, i) => ({ satisId, siraNo: i + 1, tur: p.tur, vadeTarihi: p.vade, tutar: p.tutar, aciklama: p.aciklama ?? null })) });
}

export async function satisOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const v = z.object({
      bolumId: uuid, cariId: opsUuid, yeniUnvan: opsMetin, yeniTelefon: opsMetin, yeniTckn: opsMetin, yeniEposta: opsMetin,
      durum: z.enum(["REZERVE", "SATILDI"]), tarih: tarihSema, satisFiyati: sayi({ min: 1 }), kdvOrani: sayi({ min: 0, max: 20 }),
      rezervasyonBitis: opsTarih, aciklama: opsMetin, ...planSema,
    }).parse(o);
    const b = await bolumGetir(v.bolumId);
    const u = await islemYetkisi("satis:yonet", { projeId: b.projeId });
    if (!v.cariId && !v.yeniUnvan?.trim()) throw new IslemHatasi("Alıcıyı seçin veya yeni alıcı adını yazın.");
    if (v.yeniTckn && !/^\d{10,11}$/.test(v.yeniTckn)) throw new IslemHatasi("TC kimlik no 11, vergi no 10 haneli olmalı.");
    if (v.durum === "REZERVE" && !v.rezervasyonBitis) throw new IslemHatasi("Rezervasyonun bitiş tarihini girin.");
    const { fiyat, kdv, toplam } = kdvHesapla(v.satisFiyati, v.kdvOrani);
    const plan = planUret(toplam, v, tarihDate(v.tarih));
    const s = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7340200::int, hashtext(${b.id}))`;
      if (await tx.bolumSatisi.findFirst({ where: { bolumId: b.id, durum: { not: "IPTAL" } } })) throw new IslemHatasi(`${b.kod} zaten satılmış veya rezerve.`);
      const guncel = await tx.bagimsizBolum.findUniqueOrThrow({ where: { id: b.id } });
      if (guncel.durum === "SATIS_DISI") throw new IslemHatasi(`${b.kod} satış dışı.`);
      let cariId = v.cariId;
      if (!cariId) {
        const c = await tx.cari.create({ data: { kod: await musteriKodu(tx), unvan: v.yeniUnvan!.trim(), tipler: ["MUSTERI"], telefon: v.yeniTelefon || null, eposta: v.yeniEposta || null, ...(v.yeniTckn?.length === 11 ? { tcKimlikNo: v.yeniTckn } : v.yeniTckn ? { vergiNo: v.yeniTckn } : {}) } });
        cariId = c.id;
      } else {
        const c = await tx.cari.findUniqueOrThrow({ where: { id: cariId } });
        if (!c.tipler.includes("MUSTERI")) await tx.cari.update({ where: { id: c.id }, data: { tipler: [...c.tipler, "MUSTERI"] } });
      }
      const s = await tx.bolumSatisi.create({
        data: {
          no: await satisNo(tx), bolumId: b.id, cariId, tarih: tarihDate(v.tarih), durum: v.durum, satisFiyati: fiyat, kdvOrani: v.kdvOrani, kdvTutari: kdv, toplamTutar: toplam,
          rezervasyonBitis: v.durum === "REZERVE" && v.rezervasyonBitis ? tarihDate(v.rezervasyonBitis) : null, aciklama: v.aciklama || null, olusturanId: u.id,
        },
      });
      await taksitYaz(tx, s.id, plan);
      await bolumDurumGuncelle(tx, b.id);
      await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "CREATE", sonraki: { ...s, taksit: plan.length } }, tx);
      return s;
    });
    yenile();
    hedef = `/satis/${s.id}`;
    return `${s.no} oluşturuldu.`;
  });
  if (r.ok && hedef) redirect(hedef);
  return r;
}

export async function planYenile(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const { s, u } = await satisGetir(uuid.parse(o.id));
    if (s.durum === "IPTAL") throw new IslemHatasi("İptal edilmiş satışın planı değişmez.");
    const v = z.object(planSema).parse(o);
    const plan = planUret(d(s.toplamTutar), v, s.tarih);
    await prisma.$transaction(async (tx) => {
      await taksitYaz(tx, s.id, plan);
      await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "PLAN_YENILE", sonraki: v }, tx);
    });
    yenile();
    return `Ödeme planı yenilendi (${plan.length} satır). Yapılmış tahsilatlar yeni plana vade sırasıyla dağıtıldı.`;
  });
}

export async function satisaCevir(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const { s, u } = await satisGetir(uuid.parse(fd.get("id")));
    if (s.durum !== "REZERVE") throw new IslemHatasi("Yalnız rezervasyon satışa çevrilir.");
    const t = opsTarih.parse(fd.get("tarih") || undefined);
    await prisma.$transaction(async (tx) => {
      await tx.bolumSatisi.update({ where: { id: s.id }, data: { durum: "SATILDI", rezervasyonBitis: null, ...(t ? { tarih: tarihDate(t) } : {}) } });
      await bolumDurumGuncelle(tx, s.bolumId);
      await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "SATISA_CEVIR" }, tx);
    });
    yenile();
    return `${s.no} satışa çevrildi; ${s.bolum.kod} satıldı.`;
  });
}

export async function satisIptal(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const { s, u } = await satisGetir(uuid.parse(o.id));
    if (s.durum === "IPTAL") throw new IslemHatasi("Satış zaten iptal.");
    if (s.tapuTarihi) throw new IslemHatasi("Tapusu devredilmiş satış iptal edilemez.");
    const neden = metin("İptal nedeni").parse(o.neden);
    const tahsil = (await satisDurumlari([s.id])).get(s.id)!.tahsil;
    await prisma.$transaction(async (tx) => {
      await tx.bolumSatisi.update({ where: { id: s.id }, data: { durum: "IPTAL", iptalTarihi: tarihDate(new Date().toISOString().slice(0, 10)), iptalNedeni: neden } });
      await bolumDurumGuncelle(tx, s.bolumId);
      await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "IPTAL", sonraki: { neden } }, tx);
    });
    yenile();
    return `${s.no} iptal edildi; ${s.bolum.kod} yeniden satışta.${tahsil.gt(0) ? ` Alıcıdan ${formatPara(tahsil)} tahsil edilmişti; iadeyi Finans'tan ödeme olarak girin.` : ""}`;
  });
}

export async function satisTarihleri(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const { s, u } = await satisGetir(uuid.parse(o.id));
    const v = z.object({ tapuTarihi: opsTarih, teslimTarihi: opsTarih, aciklama: opsMetin }).parse(o);
    if (v.tapuTarihi && s.durum !== "SATILDI") throw new IslemHatasi("Tapu tarihi yalnız satılmış bölüme girilir.");
    await prisma.bolumSatisi.update({ where: { id: s.id }, data: { tapuTarihi: v.tapuTarihi ? tarihDate(v.tapuTarihi) : null, teslimTarihi: v.teslimTarihi ? tarihDate(v.teslimTarihi) : null, aciklama: v.aciklama || null } });
    await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "TARIH", sonraki: v });
    yenile();
    return "Kaydedildi.";
  });
}

// ---------- Tahsilat ----------

function hesapCoz(s: string | undefined) {
  if (!s) throw new IslemHatasi("Banka hesabı veya kasa seçin.");
  const [t, id] = s.split(":");
  uuid.parse(id);
  return t === "K" ? { bankaHesabiId: null, kasaId: id } : { bankaHesabiId: id, kasaId: null };
}

export async function tahsilatEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const { s, u } = await satisGetir(uuid.parse(o.id));
    await islemYetkisi("finans:yonet");
    if (s.durum === "IPTAL") throw new IslemHatasi("İptal edilmiş satışa tahsilat girilmez.");
    const v = z.object({ tarih: tarihSema, tutar: sayi({ min: 0.01 }), hesap: z.string().optional(), belgeNo: opsMetin, aciklama: opsMetin }).parse(o);
    const t = tarihDate(v.tarih);
    if (t.getTime() > Date.now()) throw new IslemHatasi("İleri tarihli tahsilat girilemez; vadesi geldiğinde girin.");
    const tutar = kurus(v.tutar);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7340201::int, hashtext(${s.id}))`;
      const tahsil = await tx.satisTahsilati.findMany({ where: { satisId: s.id }, include: { finansHareketi: { select: { tutar: true } } } });
      const kalan = d(s.toplamTutar).sub(tahsil.reduce((x, y) => x.add(y.finansHareketi.tutar), d(0)));
      if (tutar.gt(kalan)) throw new IslemHatasi(`Kalan alacak ${formatPara(kalan)}; fazlası tahsil edilemez.`);
      const h = await tx.finansHareketi.create({
        data: { tip: "TAHSILAT", tarih: t, ...hesapCoz(v.hesap), cariId: s.cariId, projeId: s.bolum.projeId, tutar, belgeNo: v.belgeNo || s.no, aciklama: v.aciklama || `${s.no} · ${s.bolum.kod} satış tahsilatı`, olusturanId: u.id },
      });
      await tx.satisTahsilati.create({ data: { satisId: s.id, finansHareketiId: h.id } });
      await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "TAHSILAT", sonraki: { tutar: tutar.toString(), finansHareketiId: h.id } }, tx);
    });
    yenile();
    revalidatePath("/finans", "layout");
    return `${formatPara(tutar)} tahsilat kaydedildi.`;
  });
}

export async function tahsilatSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await prisma.satisTahsilati.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { finansHareketi: true } });
    const { s, u } = await satisGetir(t.satisId);
    await islemYetkisi("finans:yonet");
    if (t.finansHareketi.muhasebeyeAktarildi) throw new IslemHatasi("Muhasebeye aktarılmış tahsilat silinemez.");
    await prisma.$transaction(async (tx) => {
      await tx.finansHareketi.delete({ where: { id: t.finansHareketiId } }); // SatisTahsilati kaskadla silinir
      await auditLog({ userId: u.id, varlik: "BolumSatisi", varlikId: s.id, islem: "TAHSILAT_SIL", onceki: t.finansHareketi }, tx);
    });
    yenile();
    revalidatePath("/finans", "layout");
    return "Tahsilat silindi.";
  });
}
