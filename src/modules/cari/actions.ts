"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { CariTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";

const cariSema = z.object({
  kod: metin("Cari kodu"),
  unvan: metin("Ünvan"),
  vergiDairesi: opsMetin,
  vergiNo: z.string().regex(/^\d{10}$/, "Vergi no 10 haneli olmalı.").optional(),
  tcKimlikNo: z.string().regex(/^\d{11}$/, "TC kimlik no 11 haneli olmalı.").optional(),
  telefon: opsMetin,
  eposta: z.string().email("Geçerli bir e-posta girin.").optional(),
  adres: opsMetin,
  iban: z.string().transform((s) => s.replace(/\s/g, "").toUpperCase()).refine((s) => /^TR\d{24}$/.test(s), "IBAN TR ile başlayan 26 karakter olmalı.").optional(),
  disSistemId: opsMetin,
});

export async function cariKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("cari:yonet");
    const o = formNesnesi(fd);
    const v = cariSema.parse(o);
    const tipler = fd.getAll("tip").map(String).filter((t): t is CariTipi => t in CariTipi);
    if (tipler.length === 0) throw new IslemHatasi("En az bir cari tipi seçin (tedarikçi, taşeron, işveren...).");
    const data = {
      ...v, tipler,
      vergiDairesi: v.vergiDairesi ?? null, vergiNo: v.vergiNo ?? null, tcKimlikNo: v.tcKimlikNo ?? null,
      telefon: v.telefon ?? null, eposta: v.eposta ?? null, adres: v.adres ?? null, iban: v.iban ?? null, disSistemId: v.disSistemId ?? null,
    };
    if (o.id) {
      const onceki = await prisma.cari.findUniqueOrThrow({ where: { id: o.id } });
      const sonraki = await prisma.cari.update({ where: { id: o.id }, data });
      await auditLog({ userId: u.id, varlik: "Cari", varlikId: o.id, islem: "UPDATE", onceki, sonraki });
    } else {
      const yeni = await prisma.cari.create({ data });
      await auditLog({ userId: u.id, varlik: "Cari", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    }
    revalidatePath("/cariler");
    return "Cari kaydedildi.";
  });
}
