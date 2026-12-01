"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { opsMetin, opsSayi, opsTarih, sayi, tarih, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { revizyonKopyala } from "@/modules/kesif/service";
import { asamaSablonuUygula } from "@/modules/asama/sablon";
import { teklifHesapla, teklifKalemleriniYaz } from "./service";

const yol = (projeId: string, teklifId?: string) => `/projeler/${projeId}/teklifler${teklifId ? `/${teklifId}` : ""}`;

const parametreSema = z.object({
  tarih,
  gecerlilikTarihi: opsTarih,
  dolayliPlanId: z.string().uuid().optional(),
  riskOrani: sayi({ min: 0, max: 100 }),
  karOrani: sayi({ min: -50, max: 500 }),
  indirimTutari: opsSayi({ min: 0 }),
  kdvOrani: sayi({ min: 0, max: 100 }),
  aciklama: opsMetin,
});

function revizyonlariOku(fd: FormData) {
  return fd.getAll("revizyonId").map(String).filter(Boolean);
}

export async function teklifOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("teklif:yonet", { projeId });
    const v = parametreSema.parse(o);
    const acik = await prisma.projeTeklifi.findFirst({ where: { projeId, durum: { in: ["TASLAK", "GONDERILDI"] } } });
    if (acik) throw new IslemHatasi(`Teklif-${acik.teklifNo} hâlâ ${acik.durum === "TASLAK" ? "taslak" : "işverende"}. Önce onu sonuçlandırın veya "fiyat revizyonu" ile yeni teklif açın.`);
    const yeni = await prisma.$transaction(async (tx) => {
      const h = await teklifHesapla(tx, { projeId, revizyonIdleri: revizyonlariOku(fd), dolayliPlanId: v.dolayliPlanId ?? null, riskOrani: v.riskOrani, karOrani: v.karOrani, indirimTutari: v.indirimTutari ?? "0", kdvOrani: v.kdvOrani });
      const son = await tx.projeTeklifi.aggregate({ where: { projeId }, _max: { teklifNo: true } });
      const t = await tx.projeTeklifi.create({
        data: {
          projeId, teklifNo: (son._max.teklifNo ?? 0) + 1, tarih: tarihDate(v.tarih), gecerlilikTarihi: v.gecerlilikTarihi ? tarihDate(v.gecerlilikTarihi) : null,
          dolayliPlanId: v.dolayliPlanId ?? null, riskOrani: v.riskOrani, karOrani: v.karOrani, indirimTutari: v.indirimTutari ?? 0, kdvOrani: v.kdvOrani,
          aciklama: v.aciklama ?? null, hazirlayanId: u.id, ...h.alanlar,
          revizyonlar: { create: revizyonlariOku(fd).map((revizyonId) => ({ revizyonId })) },
        },
      });
      await teklifKalemleriniYaz(tx, t.id, h.cetvel);
      return t;
    });
    await auditLog({ userId: u.id, varlik: "ProjeTeklifi", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    hedef = yol(projeId, yeni.id);
  });
  if (hedef) redirect(hedef);
  return r;
}

async function teklifGetir(id: string) {
  const t = await prisma.projeTeklifi.findUnique({ where: { id }, include: { revizyonlar: true, proje: true } });
  if (!t) throw new IslemHatasi("Teklif bulunamadı.", "BULUNAMADI");
  return t;
}

/** Taslak teklif: parametreleri değiştir ve güncel keşif/plan rakamlarıyla yeniden hesapla */
export async function teklifGuncelle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await teklifGetir(uuid.parse(fd.get("teklifId")));
    const u = await islemYetkisi("teklif:yonet", { projeId: t.projeId });
    if (t.durum !== "TASLAK") throw new IslemHatasi("Yalnızca taslak teklif yeniden hesaplanabilir.");
    const v = parametreSema.parse(formNesnesi(fd));
    const revizyonIdleri = revizyonlariOku(fd);
    await prisma.$transaction(async (tx) => {
      const h = await teklifHesapla(tx, { projeId: t.projeId, revizyonIdleri, dolayliPlanId: v.dolayliPlanId ?? null, riskOrani: v.riskOrani, karOrani: v.karOrani, indirimTutari: v.indirimTutari ?? "0", kdvOrani: v.kdvOrani });
      await tx.projeTeklifiRevizyonu.deleteMany({ where: { teklifId: t.id } });
      await tx.projeTeklifi.update({
        where: { id: t.id },
        data: {
          tarih: tarihDate(v.tarih), gecerlilikTarihi: v.gecerlilikTarihi ? tarihDate(v.gecerlilikTarihi) : null,
          dolayliPlanId: v.dolayliPlanId ?? null, riskOrani: v.riskOrani, karOrani: v.karOrani, indirimTutari: v.indirimTutari ?? 0, kdvOrani: v.kdvOrani,
          aciklama: v.aciklama ?? null, ...h.alanlar,
          revizyonlar: { create: revizyonIdleri.map((revizyonId) => ({ revizyonId })) },
        },
      });
      await teklifKalemleriniYaz(tx, t.id, h.cetvel);
    });
    await auditLog({ userId: u.id, varlik: "ProjeTeklifi", varlikId: t.id, islem: "YENIDEN_HESAPLA", onceki: t, sonraki: v });
    revalidatePath(yol(t.projeId, t.id));
    return "Teklif yeniden hesaplandı.";
  });
}

export async function teklifGonder(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await teklifGetir(uuid.parse(fd.get("teklifId")));
    const u = await islemYetkisi("teklif:sonuclandir", { projeId: t.projeId });
    if (t.durum !== "TASLAK") throw new IslemHatasi("Teklif zaten gönderilmiş.");
    const gonderim = fd.get("gonderimTarihi")?.toString() || new Date().toISOString().slice(0, 10);
    await prisma.projeTeklifi.update({ where: { id: t.id }, data: { durum: "GONDERILDI", gonderimTarihi: tarihDate(tarih.parse(gonderim)) } });
    await auditLog({ userId: u.id, varlik: "ProjeTeklifi", varlikId: t.id, islem: "GONDERILDI" });
    revalidatePath(yol(t.projeId, t.id));
    return `Teklif-${t.teklifNo} işverene gönderildi olarak işaretlendi.`;
  });
}

/**
 * İşveren yanıtı:
 *  REVIZE → fiyat revizyonu: bu teklif kapanır, aynı parametrelerle yeni taslak teklif açılır
 *  RED    → proje "İptal edilen projeler"e düşer
 *  KABUL  → proje sözleşme sürecine geçer; teklif maliyeti "uygulama bütçesi" revizyonlarına
 *           kopyalanır (maliyetlendirme güncellemesi) ve proje aşamaları oluşturulur
 */
export async function teklifSonuclandir(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const t = await teklifGetir(uuid.parse(fd.get("teklifId")));
    const u = await islemYetkisi("teklif:sonuclandir", { projeId: t.projeId });
    const sonuc = z.enum(["KABUL", "RED", "REVIZE"]).parse(fd.get("sonuc"));
    const geriBildirim = fd.get("geriBildirim")?.toString().trim() || null;
    if (t.durum !== "GONDERILDI") throw new IslemHatasi("Yalnızca işverene gönderilmiş teklif sonuçlandırılabilir.");
    if ((sonuc === "RED" || sonuc === "REVIZE") && !geriBildirim) throw new IslemHatasi(sonuc === "RED" ? "Red nedenini yazın." : "İşverenin revizyon talebini yazın.");
    const bugun = tarihDate(new Date().toISOString().slice(0, 10));

    const mesaj = await prisma.$transaction(async (tx) => {
      if (sonuc === "REVIZE") {
        await tx.projeTeklifi.update({ where: { id: t.id }, data: { durum: "REVIZE_EDILDI", sonucTarihi: bugun, isverenGeriBildirim: geriBildirim } });
        const h = await teklifHesapla(tx, {
          projeId: t.projeId, revizyonIdleri: t.revizyonlar.map((x) => x.revizyonId), dolayliPlanId: t.dolayliPlanId,
          riskOrani: t.riskOrani.toString(), karOrani: t.karOrani.toString(), indirimTutari: t.indirimTutari.toString(), kdvOrani: t.kdvOrani.toString(),
        });
        const yeni = await tx.projeTeklifi.create({
          data: {
            projeId: t.projeId, teklifNo: t.teklifNo + 1, tarih: bugun, gecerlilikTarihi: t.gecerlilikTarihi, dolayliPlanId: t.dolayliPlanId,
            riskOrani: t.riskOrani, karOrani: t.karOrani, indirimTutari: t.indirimTutari, kdvOrani: t.kdvOrani, paraBirimi: t.paraBirimi,
            oncekiTeklifId: t.id, hazirlayanId: u.id, aciklama: `Teklif-${t.teklifNo} fiyat revizyonu: ${geriBildirim}`, ...h.alanlar,
            revizyonlar: { create: t.revizyonlar.map((x) => ({ revizyonId: x.revizyonId })) },
          },
        });
        await teklifKalemleriniYaz(tx, yeni.id, h.cetvel);
        hedef = yol(t.projeId, yeni.id);
        return `Fiyat revizyonu için Teklif-${yeni.teklifNo} taslak olarak açıldı.`;
      }
      if (sonuc === "RED") {
        await tx.projeTeklifi.update({ where: { id: t.id }, data: { durum: "RED", sonucTarihi: bugun, isverenGeriBildirim: geriBildirim } });
        if (t.proje.durum === "TEKLIF") await tx.proje.update({ where: { id: t.projeId }, data: { durum: "IPTAL" } });
        return `Teklif-${t.teklifNo} reddedildi; proje "İptal edilen projeler" arşivine taşındı.`;
      }
      // KABUL
      await tx.projeTeklifi.update({ where: { id: t.id }, data: { durum: "KABUL", sonucTarihi: bugun, isverenGeriBildirim: geriBildirim } });
      await tx.proje.update({ where: { id: t.projeId }, data: { durum: "SOZLESME_ASAMASI" } });
      for (const { revizyonId } of t.revizyonlar)
        await revizyonKopyala(tx, revizyonId, { asama: "UYGULAMA", aciklama: `Teklif-${t.teklifNo} kabulü sonrası maliyetlendirme güncellemesi` });
      if (t.dolayliPlanId) {
        const plan = await tx.dolayliMaliyetPlani.findUniqueOrThrow({ where: { id: t.dolayliPlanId }, include: { kalemler: true } });
        const son = await tx.dolayliMaliyetPlani.aggregate({ where: { projeId: t.projeId }, _max: { revizyonNo: true } });
        await tx.dolayliMaliyetPlani.create({
          data: {
            projeId: t.projeId, revizyonNo: (son._max.revizyonNo ?? 0) + 1, asama: "UYGULAMA", sureAy: plan.sureAy,
            aciklama: `Teklif-${t.teklifNo} kabulü sonrası`,
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            kalemler: { create: plan.kalemler.map(({ id, planId, ...k }) => k) },
          },
        });
      }
      await asamaSablonuUygula(tx, t.projeId);
      return `Teklif-${t.teklifNo} kabul edildi. Proje sözleşme sürecine geçti; uygulama bütçesi revizyonları ve proje aşamaları oluşturuldu.`;
    });
    await auditLog({ userId: u.id, varlik: "ProjeTeklifi", varlikId: t.id, islem: `SONUC_${sonuc}`, sonraki: { geriBildirim } });
    revalidatePath(`/projeler/${t.projeId}`, "layout");
    return mesaj;
  });
  if (hedef) redirect(hedef);
  return r;
}

export async function teklifSil(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const t = await teklifGetir(uuid.parse(fd.get("teklifId")));
    const u = await islemYetkisi("teklif:yonet", { projeId: t.projeId });
    if (t.durum !== "TASLAK") throw new IslemHatasi("Yalnızca taslak teklif silinebilir; gönderilmiş teklifler arşivde kalır.");
    await prisma.projeTeklifi.delete({ where: { id: t.id } });
    await auditLog({ userId: u.id, varlik: "ProjeTeklifi", varlikId: t.id, islem: "DELETE", onceki: t });
    hedef = yol(t.projeId);
  });
  if (hedef) redirect(hedef);
  return r;
}
