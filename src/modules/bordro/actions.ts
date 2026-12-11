"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { formatPara } from "@/lib/para";
import { onayKutusu, sayi } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { bordroHesapla } from "./service";
import type { Dilim } from "./hesap";

const donem = z.object({ yil: z.coerce.number().int().min(2020).max(2100), ay: z.coerce.number().int().min(1).max(12) });
const yenile = () => revalidatePath("/ik/bordro");

export async function bordroHesaplaKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("bordro:yonet");
    const { yil, ay } = donem.parse(formNesnesi(fd));
    const var_ = await prisma.bordro.findUnique({ where: { yil_ay: { yil, ay } } });
    if (var_?.durum === "ONAYLANDI") throw new IslemHatasi(`${ay}/${yil} bordrosu onaylı; yeniden hesaplamak için önce onayı kaldırın.`);
    if (await prisma.bordro.findFirst({ where: { yil, ay: { gt: ay }, durum: "ONAYLANDI" } })) throw new IslemHatasi("Sonraki bir ayın bordrosu onaylı; kümülatif matrah bozulur.");
    const { satirlar } = await bordroHesapla(yil, ay);
    if (!satirlar.length) throw new IslemHatasi(`${ay}/${yil} için puantajı veya aylık ücreti olan personel yok.`);
    const b = await prisma.$transaction(async (tx) => {
      const b = await tx.bordro.upsert({ where: { yil_ay: { yil, ay } }, create: { yil, ay, hesaplayanId: u.id }, update: { hesaplayanId: u.id } });
      await tx.bordroSatiri.deleteMany({ where: { bordroId: b.id } });
      await tx.bordroSatiri.createMany({
        data: satirlar.map((s) => ({
          bordroId: b.id, personelId: s.personelId, gun: s.gun, fazlaMesaiSaat: s.fazlaMesaiSaat, kaynakTutar: s.kaynakTutar, brut: s.brut, sgkMatrahi: s.sgkMatrahi, sgkIsci: s.sgkIsci,
          issizlikIsci: s.issizlikIsci, gvMatrahi: s.gvMatrahi, gelirVergisi: s.gelirVergisi, gvIstisna: s.gvIstisna, damga: s.damga, damgaIstisna: s.damgaIstisna, net: s.net,
          sgkIsveren: s.sgkIsveren, issizlikIsveren: s.issizlikIsveren, maliyet: s.maliyet, kumulatifMatrah: s.kumulatifMatrah, projeler: s.projeler,
        })),
      });
      await auditLog({ userId: u.id, varlik: "Bordro", varlikId: b.id, islem: "HESAPLA", sonraki: { yil, ay, personel: satirlar.length } }, tx);
      return b;
    });
    yenile();
    const net = satirlar.reduce((t, s) => t + Number(s.net), 0);
    return `${ay}/${yil} bordrosu hesaplandı: ${satirlar.length} personel, toplam net ${formatPara(net)}.${b ? "" : ""}`;
  });
}

export async function bordroOnay(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("bordro:yonet");
    const { yil, ay } = donem.parse(formNesnesi(fd));
    const b = await prisma.bordro.findUnique({ where: { yil_ay: { yil, ay } } });
    if (!b) throw new IslemHatasi("Bordro bulunamadı.");
    const onayla = b.durum === "TASLAK";
    if (!onayla && (await prisma.bordro.findFirst({ where: { yil, ay: { gt: ay }, durum: "ONAYLANDI" } }))) throw new IslemHatasi("Sonraki ayın bordrosu onaylı; önce onun onayını kaldırın.");
    await prisma.bordro.update({ where: { id: b.id }, data: onayla ? { durum: "ONAYLANDI", onaylayanId: u.id, onayTarihi: new Date() } : { durum: "TASLAK", onaylayanId: null, onayTarihi: null } });
    await auditLog({ userId: u.id, varlik: "Bordro", varlikId: b.id, islem: onayla ? "ONAY" : "ONAY_KALDIR" });
    yenile();
    return onayla ? `${ay}/${yil} bordrosu onaylandı.` : "Onay kaldırıldı; bordro yeniden hesaplanabilir.";
  });
}

export async function parametreKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("bordro:yonet");
    const o = formNesnesi(fd);
    const v = z.object({
      yil: z.coerce.number().int().min(2020).max(2100), asgariBrut: sayi({ min: 1 }), sgkTavanKatsayi: sayi({ min: 1, max: 20 }), sgkIsci: sayi({ min: 0, max: 50 }), issizlikIsci: sayi({ min: 0, max: 10 }),
      sgkIsveren: sayi({ min: 0, max: 50 }), tesvikPuan: sayi({ min: 0, max: 20 }), issizlikIsveren: sayi({ min: 0, max: 10 }), damga: sayi({ min: 0, max: 5 }), ucretlerNet: onayKutusu,
    }).parse(o);
    const dilimler: Dilim[] = [];
    for (let i = 0; i < 6; i++) {
      const oran = String(o[`dilimOran${i}`] ?? "").replace(",", ".").trim(), ust = String(o[`dilimUst${i}`] ?? "").replace(/\./g, "").replace(",", ".").trim();
      if (!oran) continue;
      dilimler.push({ ust: ust ? Number(ust) : null, oran: Number(oran) });
    }
    if (!dilimler.length || dilimler.some((x) => !(x.oran >= 0 && x.oran <= 50) || (x.ust !== null && !(x.ust > 0)))) throw new IslemHatasi("Gelir vergisi dilimlerini kontrol edin.");
    if (dilimler.slice(0, -1).some((x) => x.ust === null) || dilimler[dilimler.length - 1].ust !== null) throw new IslemHatasi("Yalnız son dilimin üst sınırı boş olmalı.");
    for (let i = 1; i < dilimler.length - 1; i++) if (dilimler[i].ust! <= dilimler[i - 1].ust!) throw new IslemHatasi("Dilim üst sınırları artan sırada olmalı.");
    const data = { ...v, dilimler };
    await prisma.bordroParametresi.upsert({ where: { yil: v.yil }, create: data, update: data });
    await auditLog({ userId: u.id, varlik: "BordroParametresi", varlikId: u.id, islem: "UPDATE", sonraki: data });
    yenile();
    return `${v.yil} parametreleri kaydedildi.`;
  });
}
