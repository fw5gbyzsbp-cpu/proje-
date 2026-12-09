"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Birim, CekSenetTuru, FaturaYonu, FinansHareketTipi, MaliyetBileseni, NakitYonu, ParaBirimi, TeminatTuru, TeminatYonu } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { d, kurus, normalizeSayi } from "@/lib/para";
import { metin, opsMetin, opsSayi, opsTarih, opsUuid, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { tevkifatOrani } from "@/modules/sozlesme/hesap";

const yenile = (...yollar: string[]) => { for (const y of ["/finans", ...yollar]) revalidatePath(y); };

// ---------------- Banka hesabı ve kasa ----------------

export async function hesapEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const o = formNesnesi(fd);
    const v = z.object({
      tur: z.enum(["BANKA", "KASA"]), ad: metin("Hesap adı"), banka: opsMetin, sube: opsMetin, iban: opsMetin, hesapNo: opsMetin,
      paraBirimi: z.nativeEnum(ParaBirimi).default("TRY"), acilisBakiyesi: z.string().optional(), muhasebeKodu: opsMetin, projeId: opsUuid,
    }).parse(o);
    const acilis = kurus(normalizeSayi(v.acilisBakiyesi ?? "") || 0);
    if (v.tur === "BANKA") {
      if (!v.banka) throw new IslemHatasi("Banka adını girin.");
      const iban = v.iban?.replace(/\s/g, "").toUpperCase() || null;
      if (iban && !/^TR\d{24}$/.test(iban)) throw new IslemHatasi("IBAN TR ile başlayan 26 karakter olmalı.");
      const b = await prisma.bankaHesabi.create({ data: { ad: v.ad, banka: v.banka, sube: v.sube || null, iban, hesapNo: v.hesapNo || null, paraBirimi: v.paraBirimi, acilisBakiyesi: acilis, muhasebeKodu: v.muhasebeKodu || null } });
      await auditLog({ userId: u.id, varlik: "BankaHesabi", varlikId: b.id, islem: "CREATE", sonraki: b });
    } else {
      const k = await prisma.kasa.create({ data: { ad: v.ad, projeId: v.projeId ?? null, paraBirimi: v.paraBirimi, acilisBakiyesi: acilis, muhasebeKodu: v.muhasebeKodu || null } });
      await auditLog({ userId: u.id, varlik: "Kasa", varlikId: k.id, islem: "CREATE", sonraki: k });
    }
    yenile("/finans/hesaplar");
    return `${v.ad} eklendi.`;
  });
}

export async function hesapDurum(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const id = uuid.parse(fd.get("id"));
    const aktif = fd.get("aktif") === "1";
    if (fd.get("tur") === "KASA") await prisma.kasa.update({ where: { id }, data: { aktif } });
    else await prisma.bankaHesabi.update({ where: { id }, data: { aktif } });
    await auditLog({ userId: u.id, varlik: fd.get("tur") === "KASA" ? "Kasa" : "BankaHesabi", varlikId: id, islem: aktif ? "AKTIF" : "PASIF" });
    yenile("/finans/hesaplar");
    return aktif ? "Hesap yeniden açıldı." : "Hesap kapatıldı (geçmiş hareketler korunur).";
  });
}

// ---------------- Ödeme / tahsilat / virman ----------------

/** "B:<id>" veya "K:<id>" → banka/kasa */
function hesapCoz(s: string | undefined, zorunlu = true) {
  if (!s) { if (zorunlu) throw new IslemHatasi("Banka hesabı veya kasa seçin."); return { bankaHesabiId: null, kasaId: null }; }
  const [t, id] = s.split(":");
  uuid.parse(id);
  return t === "K" ? { bankaHesabiId: null, kasaId: id } : { bankaHesabiId: id, kasaId: null };
}

export async function hareketEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const o = formNesnesi(fd);
    const v = z.object({
      tip: z.nativeEnum(FinansHareketTipi), tarih: tarihSema, hesap: z.string().optional(), hedefHesap: z.string().optional(),
      cariId: opsUuid, projeId: opsUuid, faturaId: opsUuid, hakedisId: opsUuid, tutar: sayi({ min: 0.01 }), belgeNo: opsMetin, aciklama: opsMetin,
    }).parse(o);
    const kaynak = hesapCoz(v.hesap);
    let hedef = { hedefBankaHesabiId: null as string | null, hedefKasaId: null as string | null };
    if (v.tip === "VIRMAN") {
      const h = hesapCoz(v.hedefHesap);
      if (v.hedefHesap === v.hesap) throw new IslemHatasi("Virmanda kaynak ve hedef hesap farklı olmalı.");
      hedef = { hedefBankaHesabiId: h.bankaHesabiId, hedefKasaId: h.kasaId };
    }
    if ((v.tip === "ODEME" || v.tip === "TAHSILAT") && !v.cariId) throw new IslemHatasi("Ödeme/tahsilatta cari seçin.");
    let projeId = v.projeId ?? null;
    if (v.faturaId) {
      const f = await prisma.fatura.findUniqueOrThrow({ where: { id: v.faturaId } });
      if (f.cariId !== v.cariId) throw new IslemHatasi("Fatura seçilen cariye ait değil.");
      if ((f.yon === "ALIS") !== (v.tip === "ODEME")) throw new IslemHatasi(f.yon === "ALIS" ? "Alış faturasına ödeme girilir." : "Satış faturasına tahsilat girilir.");
      projeId ??= f.projeId;
    }
    const h = await prisma.finansHareketi.create({
      data: {
        tip: v.tip, tarih: tarihDate(v.tarih), ...kaynak, ...hedef, cariId: v.tip === "VIRMAN" ? null : v.cariId ?? null, projeId,
        faturaId: v.faturaId ?? null, hakedisId: v.hakedisId ?? null, tutar: kurus(v.tutar), belgeNo: v.belgeNo || null, aciklama: v.aciklama || null, olusturanId: u.id,
      },
    });
    await auditLog({ userId: u.id, varlik: "FinansHareketi", varlikId: h.id, islem: "CREATE", sonraki: v });
    yenile("/finans/hareketler", "/finans/hesaplar", "/finans/faturalar");
    return `${{ ODEME: "Ödeme", TAHSILAT: "Tahsilat", VIRMAN: "Virman", MASRAF: "Masraf", GELIR: "Gelir" }[v.tip]} kaydedildi.`;
  });
}

export async function hareketSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const h = await prisma.finansHareketi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    if (h.muhasebeyeAktarildi) throw new IslemHatasi("Muhasebeye aktarılmış hareket silinemez.");
    if (h.cekSenetId) throw new IslemHatasi("Çek/senet hareketi çek-senet ekranından geri alınır.");
    await prisma.finansHareketi.delete({ where: { id: h.id } });
    await auditLog({ userId: u.id, varlik: "FinansHareketi", varlikId: h.id, islem: "DELETE", onceki: h });
    yenile("/finans/hareketler", "/finans/hesaplar", "/finans/faturalar");
    return "Hareket silindi.";
  });
}

// ---------------- Fatura ----------------

export async function faturaEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const o = formNesnesi(fd);
    const v = z.object({
      yon: z.nativeEnum(FaturaYonu), faturaNo: metin("Fatura no"), tarih: tarihSema, vadeTarihi: opsTarih, cariId: uuid, projeId: opsUuid, hakedisId: opsUuid, ettn: opsMetin,
    }).parse(o);
    const tanim = fd.getAll("k_tanim").map(String), birim = fd.getAll("k_birim").map(String), miktar = fd.getAll("k_miktar").map(String),
      bf = fd.getAll("k_birimFiyat").map(String), kdv = fd.getAll("k_kdv").map(String), tev = fd.getAll("k_tevkifat").map(String), bil = fd.getAll("k_bilesen").map(String);
    const kalemler = tanim.map((t, i) => ({ tanim: t.trim(), birim: birim[i], miktar: normalizeSayi(miktar[i] ?? ""), bf: normalizeSayi(bf[i] ?? ""), kdv: normalizeSayi(kdv[i] ?? "") || "0", tev: tev[i] || null, bil: bil[i] || null }))
      .filter((k) => k.tanim);
    if (!kalemler.length) throw new IslemHatasi("En az bir fatura kalemi girin.");
    let tutar = d(0), kdvT = d(0), tevT = d(0);
    const satirlar = kalemler.map((k, i) => {
      if (!(k.birim in Birim)) throw new IslemHatasi(`"${k.tanim}" için birim seçin.`);
      if (!(Number(k.miktar) > 0) || !(Number(k.bf) >= 0) || Number.isNaN(Number(k.kdv))) throw new IslemHatasi(`"${k.tanim}" için miktar, fiyat ve KDV sayı olmalı.`);
      if (k.bil && !(k.bil in MaliyetBileseni)) throw new IslemHatasi("Geçersiz maliyet bileşeni.");
      const t = kurus(d(k.miktar).mul(k.bf)), kd = kurus(t.mul(k.kdv).div(100)), tv = kurus(kd.mul(tevkifatOrani(k.tev)));
      tutar = tutar.add(t); kdvT = kdvT.add(kd); tevT = tevT.add(tv);
      return { siraNo: i + 1, tanim: k.tanim, birim: k.birim as Birim, miktar: k.miktar, birimFiyat: k.bf, kdvOrani: k.kdv, tevkifatOrani: k.tev, tutar: t, kdvTutari: kd, bilesen: (k.bil as MaliyetBileseni) || null };
    });
    if (v.hakedisId) {
      const h = await prisma.hakedis.findUniqueOrThrow({ where: { id: v.hakedisId }, include: { sozlesme: true } });
      if (h.sozlesme.cariId !== v.cariId) throw new IslemHatasi("Hakediş bu cariye ait değil.");
      if (await prisma.fatura.findFirst({ where: { hakedisId: h.id } })) throw new IslemHatasi("Bu hakedişin faturası zaten girilmiş.");
    }
    const f = await prisma.$transaction(async (tx) => {
      if (await tx.fatura.findFirst({ where: { cariId: v.cariId, faturaNo: v.faturaNo } })) throw new IslemHatasi("Bu carinin aynı numaralı faturası var.");
      const f = await tx.fatura.create({
        data: {
          faturaNo: v.faturaNo, yon: v.yon, tarih: tarihDate(v.tarih), vadeTarihi: v.vadeTarihi ? tarihDate(v.vadeTarihi) : null, cariId: v.cariId, projeId: v.projeId ?? null,
          hakedisId: v.hakedisId ?? null, ettn: v.ettn || null, tutar, kdvTutari: kdvT, tevkifatTutari: tevT, toplamTutar: tutar.add(kdvT), kalemler: { create: satirlar },
        },
      });
      // Alış faturası → proje maliyeti (hakediş faturası hariç; hakediş onayında yazıldı)
      if (v.yon === "ALIS" && v.projeId && !v.hakedisId) {
        await tx.maliyetHareketi.deleteMany({ where: { kaynakTipi: "FATURA", kaynakId: f.id } });
        const gruplar = new Map<MaliyetBileseni, ReturnType<typeof d>>();
        for (const s of satirlar) if (s.bilesen) gruplar.set(s.bilesen, (gruplar.get(s.bilesen) ?? d(0)).add(s.tutar));
        for (const [bilesen, t] of gruplar) {
          await tx.maliyetHareketi.create({ data: { projeId: v.projeId, kaynakTipi: "FATURA", kaynakId: f.id, bilesen, tarih: f.tarih, tutar: t, tutarTry: t, aciklama: `Fatura ${f.faturaNo}` } });
        }
      }
      await auditLog({ userId: u.id, varlik: "Fatura", varlikId: f.id, islem: "CREATE", sonraki: { ...v, tutar: tutar.toString() } }, tx);
      return f;
    });
    yenile("/finans/faturalar");
    return `${f.faturaNo} kaydedildi.`;
  });
}

export async function faturaSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const f = await prisma.fatura.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { _count: { select: { finansHareketleri: true } } } });
    if (f._count.finansHareketleri) throw new IslemHatasi("Ödemesi/tahsilatı girilmiş fatura silinemez; önce hareketleri silin.");
    if (f.muhasebeyeAktarildi) throw new IslemHatasi("Muhasebeye aktarılmış fatura silinemez.");
    await prisma.$transaction(async (tx) => {
      await tx.maliyetHareketi.deleteMany({ where: { kaynakTipi: "FATURA", kaynakId: f.id } });
      await tx.fatura.delete({ where: { id: f.id } });
      await auditLog({ userId: u.id, varlik: "Fatura", varlikId: f.id, islem: "DELETE", onceki: f }, tx);
    });
    yenile("/finans/faturalar");
    return "Fatura silindi.";
  });
}

// ---------------- Çek / senet ----------------

export async function cekEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const v = z.object({
      tur: z.nativeEnum(CekSenetTuru), yon: z.nativeEnum(NakitYonu), no: metin("Çek/senet no"), banka: opsMetin, sube: opsMetin, borclu: opsMetin,
      cariId: uuid, projeId: opsUuid, duzenleme: tarihSema, vade: tarihSema, tutar: sayi({ min: 0.01 }), aciklama: opsMetin,
    }).parse(formNesnesi(fd));
    if (tarihDate(v.vade) < tarihDate(v.duzenleme)) throw new IslemHatasi("Vade, düzenleme tarihinden önce olamaz.");
    const c = await prisma.cekSenet.create({
      data: { tur: v.tur, yon: v.yon, no: v.no, banka: v.banka || null, sube: v.sube || null, borclu: v.borclu || null, cariId: v.cariId, projeId: v.projeId ?? null, duzenleme: tarihDate(v.duzenleme), vade: tarihDate(v.vade), tutar: kurus(v.tutar), aciklama: v.aciklama || null },
    });
    await auditLog({ userId: u.id, varlik: "CekSenet", varlikId: c.id, islem: "CREATE", sonraki: v });
    yenile("/finans/cek-senet");
    return `${v.yon === "GELIR" ? "Alınan" : "Verilen"} ${v.tur === "CEK" ? "çek" : "senet"} kaydedildi.`;
  });
}

/** Çek/senet durum geçişi; tahsil/ödeme anında banka-kasa hareketi oluşur */
export async function cekDurum(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const o = formNesnesi(fd);
    const c = await prisma.cekSenet.findUniqueOrThrow({ where: { id: uuid.parse(o.id) } });
    const islem = z.enum(["TAHSILE_VER", "TAHSIL", "CIRO", "ODE", "KARSILIKSIZ", "IPTAL", "GERI_AL"]).parse(o.islem);
    const tarih = o.tarih ? tarihDate(tarihSema.parse(o.tarih)) : tarihDate(new Date().toISOString().slice(0, 10));
    const alinan = c.yon === "GELIR";
    const gecis: Record<typeof islem, { izinli: string[]; durum: (typeof c)["durum"]; yon?: "GELIR" | "GIDER" }> = {
      TAHSILE_VER: { izinli: ["PORTFOYDE"], durum: "TAHSILE_VERILDI", yon: "GELIR" },
      TAHSIL: { izinli: ["PORTFOYDE", "TAHSILE_VERILDI"], durum: "TAHSIL_EDILDI", yon: "GELIR" },
      CIRO: { izinli: ["PORTFOYDE"], durum: "CIROLANDI", yon: "GELIR" },
      ODE: { izinli: ["PORTFOYDE"], durum: "ODENDI", yon: "GIDER" },
      KARSILIKSIZ: { izinli: ["PORTFOYDE", "TAHSILE_VERILDI"], durum: "KARSILIKSIZ", yon: "GELIR" },
      IPTAL: { izinli: ["PORTFOYDE"], durum: "IPTAL" },
      GERI_AL: { izinli: ["TAHSILE_VERILDI", "TAHSIL_EDILDI", "CIROLANDI", "ODENDI", "KARSILIKSIZ"], durum: "PORTFOYDE" },
    };
    const g = gecis[islem];
    if (!g.izinli.includes(c.durum) || (g.yon && g.yon !== c.yon)) throw new IslemHatasi("Bu çek/senet için bu işlem yapılamaz.");
    await prisma.$transaction(async (tx) => {
      let ciroCariId = c.ciroCariId;
      if (islem === "CIRO") ciroCariId = uuid.parse(o.ciroCariId);
      if (islem === "GERI_AL") {
        await tx.finansHareketi.deleteMany({ where: { cekSenetId: c.id } });
        ciroCariId = null;
      }
      if (islem === "TAHSIL" || islem === "ODE") {
        const hesap = hesapCoz(o.hesap);
        // Çekin cari etkisi düzenlemede yazıldı; bu hareket yalnızca banka/kasayı etkiler (cariId yok)
        await tx.finansHareketi.create({ data: { tip: alinan ? "TAHSILAT" : "ODEME", tarih, ...hesap, projeId: c.projeId, cekSenetId: c.id, tutar: c.tutar, belgeNo: c.no, aciklama: `${c.tur === "CEK" ? "Çek" : "Senet"} ${alinan ? "tahsili" : "ödemesi"}`, olusturanId: u.id } });
      }
      await tx.cekSenet.update({ where: { id: c.id }, data: { durum: g.durum, ciroCariId } });
      await auditLog({ userId: u.id, varlik: "CekSenet", varlikId: c.id, islem, onceki: { durum: c.durum }, sonraki: { durum: g.durum } }, tx);
    });
    yenile("/finans/cek-senet", "/finans/hesaplar");
    return `${c.no}: durum güncellendi.`;
  });
}

// ---------------- Teminat mektubu ----------------

export async function teminatEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const v = z.object({
      yon: z.nativeEnum(TeminatYonu), tur: z.nativeEnum(TeminatTuru), mektupNo: metin("Mektup no"), banka: metin("Banka"), bankaHesabiId: opsUuid,
      cariId: uuid, projeId: opsUuid, sozlesmeId: opsUuid, tutar: sayi({ min: 0.01 }), duzenlemeTarihi: tarihSema, vadeTarihi: opsTarih,
      komisyonOrani: opsSayi({ min: 0, max: 100 }), aciklama: opsMetin,
    }).parse(formNesnesi(fd));
    let projeId = v.projeId ?? null;
    if (v.sozlesmeId) projeId ??= (await prisma.sozlesme.findUniqueOrThrow({ where: { id: v.sozlesmeId } })).projeId;
    const t = await prisma.teminatMektubu.create({
      data: {
        yon: v.yon, tur: v.tur, mektupNo: v.mektupNo, banka: v.banka, bankaHesabiId: v.bankaHesabiId ?? null, cariId: v.cariId, projeId, sozlesmeId: v.sozlesmeId ?? null,
        tutar: kurus(v.tutar), duzenlemeTarihi: tarihDate(v.duzenlemeTarihi), vadeTarihi: v.vadeTarihi ? tarihDate(v.vadeTarihi) : null, komisyonOrani: v.komisyonOrani ?? null, aciklama: v.aciklama || null,
      },
    });
    await auditLog({ userId: u.id, varlik: "TeminatMektubu", varlikId: t.id, islem: "CREATE", sonraki: v });
    yenile("/finans/teminat");
    return "Teminat mektubu kaydedildi.";
  });
}

export async function teminatDurum(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const o = formNesnesi(fd);
    const t = await prisma.teminatMektubu.findUniqueOrThrow({ where: { id: uuid.parse(o.id) } });
    const islem = z.enum(["IADE", "NAKDE", "IPTAL", "UZAT"]).parse(o.islem);
    if (t.durum !== "AKTIF") throw new IslemHatasi("Yalnızca aktif mektup için işlem yapılabilir.");
    const bugun = tarihDate(new Date().toISOString().slice(0, 10));
    if (islem === "UZAT") {
      const yeni = tarihDate(tarihSema.parse(o.vadeTarihi));
      await prisma.teminatMektubu.update({ where: { id: t.id }, data: { vadeTarihi: yeni } });
    } else {
      await prisma.teminatMektubu.update({ where: { id: t.id }, data: { durum: islem === "IADE" ? "IADE_EDILDI" : islem === "NAKDE" ? "NAKDE_CEVRILDI" : "IPTAL", iadeTarihi: islem === "IADE" ? bugun : t.iadeTarihi } });
    }
    await auditLog({ userId: u.id, varlik: "TeminatMektubu", varlikId: t.id, islem, sonraki: o });
    yenile("/finans/teminat");
    return { IADE: "Mektup iade edildi.", NAKDE: "Mektup nakde çevrildi olarak işaretlendi.", IPTAL: "Mektup iptal edildi.", UZAT: "Vade uzatıldı." }[islem];
  });
}
