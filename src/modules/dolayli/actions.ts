"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DolayliHesapTipi, DolayliKategori } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin, opsSayi, sayi, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";

const yol = (projeId: string, planId?: string) => `/projeler/${projeId}/dolayli${planId ? `?plan=${planId}` : ""}`;

async function planGetir(planId: string) {
  const p = await prisma.dolayliMaliyetPlani.findUnique({ where: { id: planId }, include: { teklifler: { select: { durum: true, teklifNo: true } } } });
  if (!p) throw new IslemHatasi("Plan bulunamadı.", "BULUNAMADI");
  return p;
}

/** Gönderilmiş bir teklifte kullanılan plan değiştirilemez (teklifin dayanağı bozulmasın) */
function duzenlenebilir(p: Awaited<ReturnType<typeof planGetir>>) {
  const kilitli = p.teklifler.find((t) => t.durum !== "TASLAK");
  if (kilitli) throw new IslemHatasi(`Plan-${p.revizyonNo}, Teklif-${kilitli.teklifNo} içinde kullanıldığı için kilitli. Yeni plan revizyonu oluşturun.`);
}

export async function planOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("teklif:yonet", { projeId });
    const v = z.object({ sureAy: sayi({ min: 0.5, max: 240 }), aciklama: opsMetin, kaynakPlanId: z.string().uuid().optional(), asama: z.enum(["TEKLIF", "UYGULAMA"]).default("TEKLIF") }).parse(o);
    const yeni = await prisma.$transaction(async (tx) => {
      const son = await tx.dolayliMaliyetPlani.aggregate({ where: { projeId }, _max: { revizyonNo: true } });
      const plan = await tx.dolayliMaliyetPlani.create({
        data: { projeId, revizyonNo: (son._max.revizyonNo ?? -1) + 1, sureAy: v.sureAy, aciklama: v.aciklama ?? null, asama: v.asama },
      });
      if (v.kaynakPlanId) {
        const kalemler = await tx.dolayliMaliyetKalemi.findMany({ where: { planId: v.kaynakPlanId } });
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        await tx.dolayliMaliyetKalemi.createMany({ data: kalemler.map(({ id, planId: _p, ...k }) => ({ ...k, planId: plan.id })) });
      }
      return plan;
    });
    await auditLog({ userId: u.id, varlik: "DolayliMaliyetPlani", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    hedef = yol(projeId, yeni.id);
  });
  if (hedef) redirect(hedef);
  return r;
}

export async function planGuncelle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const p = await planGetir(uuid.parse(fd.get("planId")));
    const u = await islemYetkisi("teklif:yonet", { projeId: p.projeId });
    duzenlenebilir(p);
    const v = z.object({ sureAy: sayi({ min: 0.5, max: 240 }), aciklama: opsMetin }).parse(formNesnesi(fd));
    await prisma.dolayliMaliyetPlani.update({ where: { id: p.id }, data: { sureAy: v.sureAy, aciklama: v.aciklama ?? null } });
    await auditLog({ userId: u.id, varlik: "DolayliMaliyetPlani", varlikId: p.id, islem: "UPDATE", onceki: p, sonraki: v });
    revalidatePath(yol(p.projeId));
    return "Plan güncellendi.";
  });
}

export async function planGecerliYap(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const p = await planGetir(uuid.parse(fd.get("planId")));
    const u = await islemYetkisi("teklif:yonet", { projeId: p.projeId });
    await prisma.$transaction([
      prisma.dolayliMaliyetPlani.updateMany({ where: { projeId: p.projeId }, data: { gecerliButce: false } }),
      prisma.dolayliMaliyetPlani.update({ where: { id: p.id }, data: { gecerliButce: true } }),
    ]);
    await auditLog({ userId: u.id, varlik: "DolayliMaliyetPlani", varlikId: p.id, islem: "GECERLI_BUTCE" });
    revalidatePath(yol(p.projeId));
    return `Plan-${p.revizyonNo} proje bütçesine dahil edildi.`;
  });
}

const kalemSema = z.object({
  planId: uuid,
  kategori: z.nativeEnum(DolayliKategori, { errorMap: () => ({ message: "Kategori seçin." }) }),
  tanim: metin("Tanım"),
  hesapTipi: z.nativeEnum(DolayliHesapTipi),
  aylikTutar: opsSayi({ min: 0 }),
  ayAdedi: opsSayi({ min: 0 }),
  oran: opsSayi({ min: 0, max: 100 }),
  tutar: opsSayi({ min: 0 }),
  aciklama: opsMetin,
});

export async function dolayliKalemKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = kalemSema.parse(o);
    const p = await planGetir(v.planId);
    const u = await islemYetkisi("teklif:yonet", { projeId: p.projeId });
    duzenlenebilir(p);
    if (v.hesapTipi === "AYLIK" && !v.aylikTutar) throw new IslemHatasi("Aylık tutar girin.");
    if (v.hesapTipi === "GOTURU" && !v.tutar) throw new IslemHatasi("Tutar girin.");
    if (v.hesapTipi === "ORAN" && !v.oran) throw new IslemHatasi("Oran girin.");
    const data = {
      planId: p.id, kategori: v.kategori, tanim: v.tanim, hesapTipi: v.hesapTipi, aciklama: v.aciklama ?? null,
      aylikTutar: v.hesapTipi === "AYLIK" ? v.aylikTutar : null,
      ayAdedi: v.hesapTipi === "AYLIK" ? v.ayAdedi ?? null : null,
      oran: v.hesapTipi === "ORAN" ? v.oran : null,
      tutar: v.hesapTipi === "GOTURU" ? v.tutar : null,
    };
    if (o.id) {
      const onceki = await prisma.dolayliMaliyetKalemi.findUniqueOrThrow({ where: { id: o.id } });
      const sonraki = await prisma.dolayliMaliyetKalemi.update({ where: { id: o.id }, data });
      await auditLog({ userId: u.id, varlik: "DolayliMaliyetKalemi", varlikId: o.id, islem: "UPDATE", onceki, sonraki });
    } else {
      const son = await prisma.dolayliMaliyetKalemi.aggregate({ where: { planId: p.id }, _max: { siraNo: true } });
      const yeni = await prisma.dolayliMaliyetKalemi.create({ data: { ...data, siraNo: (son._max.siraNo ?? 0) + 1 } });
      await auditLog({ userId: u.id, varlik: "DolayliMaliyetKalemi", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    }
    revalidatePath(yol(p.projeId));
    return "Kalem kaydedildi.";
  });
}

export async function dolayliKalemSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.dolayliMaliyetKalemi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const p = await planGetir(k.planId);
    const u = await islemYetkisi("teklif:yonet", { projeId: p.projeId });
    duzenlenebilir(p);
    await prisma.dolayliMaliyetKalemi.delete({ where: { id: k.id } });
    await auditLog({ userId: u.id, varlik: "DolayliMaliyetKalemi", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(yol(p.projeId));
    return "Kalem silindi.";
  });
}
