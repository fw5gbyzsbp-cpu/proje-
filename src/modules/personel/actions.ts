"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { MaliyetBileseni, UcretTipi, YakaTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, onayKutusu, opsMetin, opsSayi, opsTarih, opsUuid, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { tcGecerli } from "./tc";

const sema = z.object({
  adSoyad: metin("Ad soyad"),
  tcKimlikNo: z.string().refine(tcGecerli, "TC kimlik no geçersiz.").optional(),
  telefon: opsMetin,
  meslekId: uuid,
  taseronCariId: opsUuid,
  yakaTipi: z.nativeEnum(YakaTipi).default("MAVI_YAKA"),
  gorevUnvani: opsMetin,
  ucretTipi: z.nativeEnum(UcretTipi),
  gunlukUcret: opsSayi({ min: 0 }),
  saatlikUcret: opsSayi({ min: 0 }),
  aylikUcret: opsSayi({ min: 0 }),
  fazlaMesaiSaatUcreti: opsSayi({ min: 0 }),
  iseGiris: opsTarih,
  istenCikis: opsTarih,
  sgkGirisTarihi: opsTarih,
  iban: opsMetin,
  aktif: onayKutusu,
});

export async function personelKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("personel:yonet");
    const o = formNesnesi(fd);
    const v = sema.parse({ ...o, aktif: o.id ? o.aktif : "on" });
    const ucret = { GUNLUK: v.gunlukUcret, SAATLIK: v.saatlikUcret, AYLIK: v.aylikUcret }[v.ucretTipi];
    if (!ucret) throw new IslemHatasi(`${v.ucretTipi === "GUNLUK" ? "Günlük yevmiye" : v.ucretTipi === "SAATLIK" ? "Saatlik ücret" : "Aylık ücret"} girin.`);
    if (v.iseGiris && v.istenCikis && v.istenCikis < v.iseGiris) throw new IslemHatasi("İşten çıkış, işe girişten önce olamaz.");
    const t = (x?: string) => (x ? tarihDate(x) : null);
    const data = {
      adSoyad: v.adSoyad, tcKimlikNo: v.tcKimlikNo ?? null, telefon: v.telefon ?? null, meslekId: v.meslekId,
      taseronCariId: v.taseronCariId ?? null, yakaTipi: v.yakaTipi, gorevUnvani: v.gorevUnvani ?? null, ucretTipi: v.ucretTipi,
      gunlukUcret: v.gunlukUcret ?? null, saatlikUcret: v.saatlikUcret ?? null, aylikUcret: v.aylikUcret ?? null,
      fazlaMesaiSaatUcreti: v.fazlaMesaiSaatUcreti ?? null, iseGiris: t(v.iseGiris), istenCikis: t(v.istenCikis),
      sgkGirisTarihi: t(v.sgkGirisTarihi), iban: v.iban?.replace(/\s/g, "").toUpperCase() ?? null, aktif: v.aktif,
    };
    if (o.id) {
      const onceki = await prisma.personel.findUniqueOrThrow({ where: { id: o.id } });
      const sonraki = await prisma.personel.update({ where: { id: o.id }, data: { ...data, version: { increment: 1 } } });
      await auditLog({ userId: u.id, varlik: "Personel", varlikId: o.id, islem: "UPDATE", onceki, sonraki });
    } else {
      const yeni = await prisma.personel.create({ data });
      await auditLog({ userId: u.id, varlik: "Personel", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    }
    revalidatePath("/personel");
    return `${v.adSoyad} kaydedildi. (Ücret değişikliği geçmiş puantajları etkilemez.)`;
  });
}

export async function meslekEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("personel:yonet");
    const v = z.object({ ad: metin("Meslek adı"), varsayilanBilesen: z.nativeEnum(MaliyetBileseni).default("ISCILIK") }).parse(formNesnesi(fd));
    const m = await prisma.meslek.create({ data: v });
    await auditLog({ userId: u.id, varlik: "Meslek", varlikId: m.id, islem: "CREATE", sonraki: m });
    revalidatePath("/personel");
    return `"${m.ad}" eklendi.`;
  });
}
