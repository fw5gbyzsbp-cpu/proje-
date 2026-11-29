"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin, sayi } from "@/lib/sema";
import { islemYetkisi } from "@/modules/yetki/guard";
import { lisansYukle } from "@/modules/lisans/service";
import { IslemHatasi } from "@/modules/yetki/guard";

const ayarSema = z.object({
  unvan: metin("Ünvan"),
  vergiDairesi: opsMetin,
  vergiNo: opsMetin,
  adres: opsMetin,
  telefon: opsMetin,
  eposta: opsMetin,
  varsayilanKdv: sayi({ min: 0, max: 100 }),
  fazlaMesaiKatsayisi: sayi({ min: 1, max: 5 }),
  gunlukCalismaSaati: sayi({ min: 1, max: 24 }),
  sahaKilitGun: sayi({ min: 0, max: 365 }).transform(Number),
});

export async function ayarKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ayar:yonet");
    const v = ayarSema.parse(formNesnesi(fd));
    const data = { ...v, vergiDairesi: v.vergiDairesi ?? null, vergiNo: v.vergiNo ?? null, adres: v.adres ?? null, telefon: v.telefon ?? null, eposta: v.eposta ?? null };
    const onceki = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
    const sonraki = await prisma.sirketAyarlari.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    await auditLog({ userId: u.id, varlik: "SirketAyarlari", varlikId: "1", islem: "UPDATE", onceki, sonraki });
    revalidatePath("/", "layout");
    return "Şirket ayarları kaydedildi.";
  });
}

export async function lisansDosyasiYukle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    // Lisans süresi dolmuşken de yeni lisans yüklenebilmeli
    const u = await islemYetkisi("lisans:yonet", { lisansHaric: true });
    let icerik = fd.get("icerik")?.toString().trim() ?? "";
    const dosya = fd.get("dosya");
    if (!icerik && dosya instanceof File && dosya.size > 0) icerik = (await dosya.text()).trim();
    if (!icerik) throw new IslemHatasi("Lisans dosyası seçin veya içeriğini yapıştırın.");
    const r = await lisansYukle(icerik);
    if (!r.ok) throw new IslemHatasi(r.hata);
    await auditLog({ userId: u.id, varlik: "License", varlikId: r.yuk.lisansAnahtari, islem: "YUKLE", sonraki: r.yuk });
    revalidatePath("/", "layout");
    return `Lisans yüklendi: ${r.yuk.musteriUnvani} · ${r.yuk.maxKullanici} kullanıcı · ${r.yuk.maxEszamanliOturum} eş zamanlı oturum.`;
  });
}
