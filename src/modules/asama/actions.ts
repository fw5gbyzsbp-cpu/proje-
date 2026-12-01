"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { AsamaDurumu, AsamaGrubu } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin, opsTarih, opsUuid, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { asamaSablonuUygula } from "./sablon";

const yol = (projeId: string) => `/projeler/${projeId}/asamalar`;

export async function sablonUygula(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("asama:yonet", { projeId });
    await prisma.$transaction((tx) => asamaSablonuUygula(tx, projeId));
    await auditLog({ userId: u.id, varlik: "ProjeAsamasi", varlikId: projeId, islem: "SABLON_UYGULA" });
    revalidatePath(yol(projeId));
    return "Standart proje aşamaları eklendi.";
  });
}

export async function asamaGuncelle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const a = await prisma.projeAsamasi.findUnique({ where: { id: uuid.parse(o.id) }, include: { proje: true } });
    if (!a) throw new IslemHatasi("Aşama bulunamadı.", "BULUNAMADI");
    const u = await islemYetkisi("asama:yonet", { projeId: a.projeId });
    const v = z.object({ durum: z.nativeEnum(AsamaDurumu), planlananTarih: opsTarih, gerceklesenTarih: opsTarih, sorumluId: opsUuid, aciklama: opsMetin }).parse(o);
    const gerceklesen = v.gerceklesenTarih ?? (v.durum === "TAMAMLANDI" && !a.gerceklesenTarih ? new Date().toISOString().slice(0, 10) : undefined);
    const notlar: string[] = [];
    await prisma.$transaction(async (tx) => {
      await tx.projeAsamasi.update({
        where: { id: a.id },
        data: {
          durum: v.durum, sorumluId: v.sorumluId ?? null, aciklama: v.aciklama ?? null,
          planlananTarih: v.planlananTarih ? tarihDate(v.planlananTarih) : null,
          gerceklesenTarih: gerceklesen ? tarihDate(gerceklesen) : v.durum === "TAMAMLANDI" ? a.gerceklesenTarih : null,
        },
      });
      // Süreç haritasındaki durum geçişleri
      if (v.durum === "TAMAMLANDI" && (a.kod === "YER_TESLIMI" || a.kod === "INSAAT_BASLANGICI") && ["TEKLIF", "SOZLESME_ASAMASI"].includes(a.proje.durum)) {
        await tx.proje.update({ where: { id: a.projeId }, data: { durum: "DEVAM_EDIYOR", baslangic: a.proje.baslangic ?? (gerceklesen ? tarihDate(gerceklesen) : new Date()) } });
        notlar.push("Proje durumu: Devam Ediyor (inşaat başladı).");
      }
      if (v.durum === "TAMAMLANDI" && a.kod === "PROJE_KAPANISI" && a.proje.durum !== "TAMAMLANDI") {
        await tx.proje.update({ where: { id: a.projeId }, data: { durum: "TAMAMLANDI" } });
        notlar.push('Proje "Tamamlanan projeler" arşivine taşındı.');
      }
    });
    await auditLog({ userId: u.id, varlik: "ProjeAsamasi", varlikId: a.id, islem: "UPDATE", onceki: a, sonraki: v });
    revalidatePath(`/projeler/${a.projeId}`, "layout");
    return [`"${a.ad}" güncellendi.`, ...notlar].join(" ");
  });
}

export async function asamaEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("asama:yonet", { projeId });
    const v = z.object({ grup: z.nativeEnum(AsamaGrubu), ad: metin("Aşama adı"), planlananTarih: opsTarih }).parse(o);
    const son = await prisma.projeAsamasi.aggregate({ where: { projeId, grup: v.grup }, _max: { siraNo: true } });
    const a = await prisma.projeAsamasi.create({
      data: { projeId, grup: v.grup, ad: v.ad, siraNo: (son._max.siraNo ?? 0) + 1, planlananTarih: v.planlananTarih ? tarihDate(v.planlananTarih) : null },
    });
    await auditLog({ userId: u.id, varlik: "ProjeAsamasi", varlikId: a.id, islem: "CREATE", sonraki: a });
    revalidatePath(yol(projeId));
    return "Aşama eklendi.";
  });
}

export async function asamaSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const a = await prisma.projeAsamasi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("asama:yonet", { projeId: a.projeId });
    if (a.kod) throw new IslemHatasi('Standart aşamalar silinemez; gerekmiyorsa durumunu "Gerekmiyor" yapın.');
    await prisma.$transaction([prisma.dosya.updateMany({ where: { asamaId: a.id }, data: { asamaId: null } }), prisma.projeAsamasi.delete({ where: { id: a.id } })]);
    await auditLog({ userId: u.id, varlik: "ProjeAsamasi", varlikId: a.id, islem: "DELETE", onceki: a });
    revalidatePath(yol(a.projeId));
    return "Aşama silindi.";
  });
}
