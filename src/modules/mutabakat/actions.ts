"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { d, formatPara } from "@/lib/para";
import { opsMetin, opsUuid, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { tarihTR } from "@/lib/etiket";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { hakedisYenidenHesapla } from "@/modules/sozlesme/service";
import { mutabakatYaz } from "./service";

const yol = (sid: string) => `/sozlesmeler/${sid}/mutabakat`;
const yenile = (sid: string) => { revalidatePath(yol(sid)); revalidatePath(`/sozlesmeler/${sid}`, "layout"); };
const ACIK_HAKEDIS = ["TASLAK", "REDDEDILDI"];

async function taseronSozlesmesi(id: string) {
  const s = await prisma.sozlesme.findFirst({ where: { id, deletedAt: null } });
  if (!s) throw new IslemHatasi("Sözleşme bulunamadı.");
  if (s.tip !== "TASERON") throw new IslemHatasi("Malzeme mutabakatı yalnız taşeron sözleşmelerinde yapılır.");
  return s;
}

// ---------- Sarfiyat normları ----------

export async function normKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const v = z.object({ sozlesmeKalemiId: uuid, malzemeId: uuid, birimBasinaMiktar: sayi({ min: 0.0001 }), fireOrani: sayi({ min: 0, max: 100 }) }).parse(formNesnesi(fd));
    const k = await prisma.sozlesmeKalemi.findUniqueOrThrow({ where: { id: v.sozlesmeKalemiId } });
    const s = await taseronSozlesmesi(k.sozlesmeId);
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    const m = await prisma.malzeme.findUniqueOrThrow({ where: { id: v.malzemeId } });
    const n = await prisma.malzemeSarfiyatNormu.upsert({
      where: { sozlesmeKalemiId_malzemeId: { sozlesmeKalemiId: k.id, malzemeId: m.id } },
      create: { sozlesmeKalemiId: k.id, malzemeId: m.id, birimBasinaMiktar: v.birimBasinaMiktar, fireOrani: v.fireOrani },
      update: { birimBasinaMiktar: v.birimBasinaMiktar, fireOrani: v.fireOrani },
    });
    await auditLog({ userId: u.id, varlik: "MalzemeSarfiyatNormu", varlikId: n.id, islem: "UPSERT", sonraki: n });
    yenile(s.id);
    return `${k.tanim}: ${m.ad} normu kaydedildi.`;
  });
}

export async function normSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const n = await prisma.malzemeSarfiyatNormu.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { sozlesmeKalemi: true } });
    const s = await taseronSozlesmesi(n.sozlesmeKalemi.sozlesmeId);
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    await prisma.malzemeSarfiyatNormu.delete({ where: { id: n.id } });
    await auditLog({ userId: u.id, varlik: "MalzemeSarfiyatNormu", varlikId: n.id, islem: "DELETE", onceki: n });
    yenile(s.id);
    return "Norm silindi.";
  });
}

// ---------- Mutabakat ----------

export async function mutabakatOlustur(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const v = z.object({ sozlesmeId: uuid, donemBit: tarihSema, aciklama: opsMetin }).parse(formNesnesi(fd));
    const s = await taseronSozlesmesi(v.sozlesmeId);
    const u = await islemYetkisi("hakedis:hazirla", { projeId: s.projeId });
    if (s.durum !== "ONAYLANDI") throw new IslemHatasi("Sözleşme onaylanmadan mutabakat yapılamaz.");
    const bit = tarihDate(v.donemBit);
    const sonuc = await prisma.$transaction(async (tx) => {
      if (await tx.malzemeMutabakati.findFirst({ where: { sozlesmeId: s.id, durum: "TASLAK" } })) throw new IslemHatasi("Açık (taslak) bir mutabakat var; önce onu sonuçlandırın veya silin.");
      const onceki = await tx.malzemeMutabakati.findFirst({ where: { sozlesmeId: s.id, durum: "ONAYLANDI" }, orderBy: { donemBit: "desc" } });
      if (onceki && bit <= onceki.donemBit) throw new IslemHatasi(`Dönem sonu, son mutabakat tarihinden (${tarihTR(onceki.donemBit)}) sonra olmalı.`);
      const bas = onceki ? new Date(onceki.donemBit.getTime() + 86_400_000) : s.baslangic ?? s.imzaTarihi ?? bit;
      const m = await tx.malzemeMutabakati.create({ data: { sozlesmeId: s.id, donemBas: bas > bit ? bit : bas, donemBit: bit, aciklama: v.aciklama ?? null } });
      const satirlar = await mutabakatYaz(tx, m.id);
      await auditLog({ userId: u.id, varlik: "MalzemeMutabakati", varlikId: m.id, islem: "CREATE", sonraki: { donemBit: v.donemBit, satir: satirlar.length } }, tx);
      return satirlar;
    });
    yenile(s.id);
    if (!sonuc.length) return "Mutabakat açıldı; bu taşerona verilmiş malzeme veya tanımlı norm bulunamadı.";
    const kesinti = sonuc.reduce((t, x) => t.add(x.kesintiTutari), d(0));
    return `Mutabakat hazırlandı: ${sonuc.length} malzeme, kesinti ${formatPara(kesinti)}.`;
  });
}

async function mutabakatGetir(id: string) {
  const m = await prisma.malzemeMutabakati.findUniqueOrThrow({ where: { id }, include: { hakedis: true } });
  const s = await taseronSozlesmesi(m.sozlesmeId);
  const u = await islemYetkisi("hakedis:hazirla", { projeId: s.projeId });
  return { m, s, u };
}

export async function mutabakatYenile(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const { m, s } = await mutabakatGetir(uuid.parse(fd.get("id")));
    if (m.durum !== "TASLAK") throw new IslemHatasi("Yalnız taslak mutabakat yeniden hesaplanır.");
    await prisma.$transaction((tx) => mutabakatYaz(tx, m.id));
    yenile(s.id);
    return "Mutabakat güncel stok ve metrajla yeniden hesaplandı.";
  });
}

/** Onayla; kesinti varsa açık bir hakedişe bağlanır ve hakedişte "Malzeme bedeli" kesintisi olur */
export async function mutabakatOnayla(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const { m, s, u } = await mutabakatGetir(uuid.parse(o.id));
    const hakedisId = opsUuid.parse(o.hakedisId);
    if (m.durum !== "TASLAK") throw new IslemHatasi("Mutabakat zaten sonuçlanmış.");
    const mesaj = await prisma.$transaction(async (tx) => {
      const satirlar = await mutabakatYaz(tx, m.id); // onay anındaki güncel rakamlar
      const kesinti = satirlar.reduce((t, x) => t.add(x.kesintiTutari), d(0));
      let h = null;
      if (hakedisId) {
        h = await tx.hakedis.findUniqueOrThrow({ where: { id: hakedisId } });
        if (h.sozlesmeId !== s.id || !ACIK_HAKEDIS.includes(h.durum)) throw new IslemHatasi("Yalnız bu sözleşmenin taslak hakedişine bağlanabilir.");
      } else if (kesinti.gt(0)) throw new IslemHatasi(`${formatPara(kesinti)} kesinti var; kesileceği hakedişi seçin.`);
      await tx.malzemeMutabakati.update({ where: { id: m.id }, data: { durum: "ONAYLANDI", hakedisId: h?.id ?? null } });
      if (h) await hakedisYenidenHesapla(tx, h.id);
      await auditLog({ userId: u.id, varlik: "MalzemeMutabakati", varlikId: m.id, islem: "ONAYLA", sonraki: { hakedisId: h?.id ?? null, kesinti: kesinti.toString() } }, tx);
      return h ? `Mutabakat onaylandı; ${formatPara(kesinti)} ${h.no}. hakedişe kesinti olarak işlendi.` : "Mutabakat onaylandı (kesinti yok).";
    });
    yenile(s.id);
    return mesaj;
  });
}

/** Onayı geri al: yalnız en son mutabakat ve hakedişi hâlâ taslaksa */
export async function mutabakatGeriAl(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const { m, s, u } = await mutabakatGetir(uuid.parse(fd.get("id")));
    if (m.durum !== "ONAYLANDI") throw new IslemHatasi("Mutabakat onaylı değil.");
    if (m.hakedis && !ACIK_HAKEDIS.includes(m.hakedis.durum)) throw new IslemHatasi(`${m.hakedis.no}. hakediş onaya gitti; mutabakat geri alınamaz.`);
    const sonra = await prisma.malzemeMutabakati.count({ where: { sozlesmeId: s.id, donemBit: { gt: m.donemBit } } });
    if (sonra) throw new IslemHatasi("Sonraki tarihli mutabakat var; önce onu silin.");
    await prisma.$transaction(async (tx) => {
      await tx.malzemeMutabakati.update({ where: { id: m.id }, data: { durum: "TASLAK", hakedisId: null } });
      if (m.hakedisId) await hakedisYenidenHesapla(tx, m.hakedisId);
      await auditLog({ userId: u.id, varlik: "MalzemeMutabakati", varlikId: m.id, islem: "GERI_AL" }, tx);
    });
    yenile(s.id);
    return "Onay geri alındı; mutabakat taslağa döndü.";
  });
}

export async function mutabakatSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const { m, s, u } = await mutabakatGetir(uuid.parse(fd.get("id")));
    if (m.durum !== "TASLAK") throw new IslemHatasi("Onaylı mutabakat silinemez; önce onayı geri alın.");
    await prisma.malzemeMutabakati.delete({ where: { id: m.id } });
    await auditLog({ userId: u.id, varlik: "MalzemeMutabakati", varlikId: m.id, islem: "DELETE" });
    yenile(s.id);
    return "Mutabakat silindi.";
  });
}
