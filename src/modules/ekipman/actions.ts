"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Birim, EkipmanSahiplik } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { normalizeSayi } from "@/lib/para";
import { metin, onayKutusu, opsMetin, opsSayi, opsUuid, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { maliyetSil, maliyetYaz, sahaTarihKontrol } from "@/modules/saha/service";
import { ekipmanHesapla } from "@/modules/saha/hesap";

const kartSema = z.object({
  kod: metin("Ekipman kodu"),
  ad: metin("Ekipman adı"),
  tur: metin("Tür"),
  plakaSeriNo: opsMetin,
  sahiplik: z.nativeEnum(EkipmanSahiplik),
  cariId: opsUuid,
  birim: z.enum(["SAAT", "GUN", "SEFER", "AY"]),
  birimFiyat: opsSayi({ min: 0 }),
  operatorDahil: onayKutusu,
  yakitDahil: onayKutusu,
  aktif: onayKutusu,
});

export async function ekipmanKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("saha:giris");
    const o = formNesnesi(fd);
    const v = kartSema.parse({ ...o, aktif: o.id ? o.aktif : "on" });
    if (v.sahiplik !== "OZMAL" && !v.cariId) throw new IslemHatasi("Kiralık, taşeron veya leasing ekipmanı için firma (cari) seçin.");
    const data = { ...v, birim: v.birim as Birim, plakaSeriNo: v.plakaSeriNo ?? null, cariId: v.cariId ?? null, birimFiyat: v.birimFiyat ?? null };
    if (o.id) {
      const onceki = await prisma.ekipman.findUniqueOrThrow({ where: { id: o.id } });
      const sonraki = await prisma.ekipman.update({ where: { id: o.id }, data: { ...data, version: { increment: 1 } } });
      await auditLog({ userId: u.id, varlik: "Ekipman", varlikId: o.id, islem: "UPDATE", onceki, sonraki });
    } else {
      const yeni = await prisma.ekipman.create({ data });
      await auditLog({ userId: u.id, varlik: "Ekipman", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    }
    revalidatePath("/ekipmanlar");
    return `${v.ad} kaydedildi.`;
  });
}

/** Günlük ekipman puantajı (ızgara) */
export async function ekipmanPuantajKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("saha:giris", { projeId });
    const tarih = tarihDate(tarihSema.parse(fd.get("tarih")));
    await sahaTarihKontrol(u, projeId, tarih);
    const ids = fd.getAll("eid").map(String);
    const ekipmanlar = await prisma.ekipman.findMany({ where: { id: { in: ids } } });
    const mevcut = await prisma.ekipmanPuantaji.findMany({ where: { projeId, tarih, ekipmanId: { in: ids } } });
    const mmap = new Map(mevcut.map((m) => [m.ekipmanId, m]));
    const al = (k: string, id: string) => { const v = fd.get(`${k}_${id}`)?.toString().trim(); return v ? normalizeSayi(v) : ""; };
    let yazilan = 0, silinen = 0;
    await prisma.$transaction(async (tx) => {
      for (const e of ekipmanlar) {
        const calisma = al("calisma", e.id), sefer = al("sefer", e.id), bekleme = al("bekleme", e.id), ariza = al("ariza", e.id), yakit = al("yakit", e.id);
        const aciklama = fd.get(`not_${e.id}`)?.toString().trim() || null;
        const eski = mmap.get(e.id);
        const bos = !calisma && !sefer && !bekleme && !ariza && !yakit;
        if (bos) {
          if (eski && !eski.deletedAt) {
            await tx.ekipmanPuantaji.update({ where: { id: eski.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
            await maliyetSil(tx, "EKIPMAN", eski.id);
            silinen++;
          }
          continue;
        }
        const sayilar = [calisma, sefer, bekleme, ariza, yakit].map((x) => Number(x || 0));
        if (sayilar.some((x) => !(x >= 0)) || Number(calisma || 0) + Number(bekleme || 0) + Number(ariza || 0) > 24)
          throw new IslemHatasi(`${e.ad}: saatler negatif olamaz, toplam 24'ü geçemez.`);
        if (e.birimFiyat === null && e.sahiplik !== "OZMAL") throw new IslemHatasi(`${e.ad}: ekipman kartında birim fiyat yok.`);
        const h = ekipmanHesapla({ birim: e.birim, birimFiyat: e.birimFiyat ?? 0 }, { calismaSaati: calisma || 0, seferSayisi: sefer || 0 });
        const data = {
          calismaSaati: calisma || 0, beklemeSaati: bekleme || 0, arizaSaati: ariza || 0, seferSayisi: sefer || null, yakitLt: yakit || null,
          hakedisMiktari: h.hakedisMiktari, birimFiyat: h.birimFiyat, tutar: h.tutar, aciklama, deletedAt: null, olusturanId: u.id,
        };
        const k = eski
          ? await tx.ekipmanPuantaji.update({ where: { id: eski.id }, data: { ...data, version: { increment: 1 } } })
          : await tx.ekipmanPuantaji.create({ data: { ...data, projeId, ekipmanId: e.id, tarih } });
        await maliyetYaz(tx, { projeId, kaynakTipi: "EKIPMAN", kaynakId: k.id, tarih, tutar: h.tutar, bilesen: "MAKINE", kesifKalemiId: k.kesifKalemiId, aciklama: `${e.ad} puantaj` });
        yazilan++;
      }
    });
    await auditLog({ userId: u.id, varlik: "EkipmanPuantaji", varlikId: projeId, islem: "GUN_KAYDET", sonraki: { tarih, yazilan, silinen } });
    revalidatePath(`/projeler/${projeId}/ekipman`);
    return `${yazilan} ekipmanın puantajı kaydedildi${silinen ? `, ${silinen} kayıt kaldırıldı` : ""}.`;
  });
}
