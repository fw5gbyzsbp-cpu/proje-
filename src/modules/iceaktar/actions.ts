"use server";
import { sahaGirisleriniStogaAktar } from "@/modules/stok/service";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, type EylemSonucu } from "@/lib/eylem";
import { uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { dosyaOku, dosyaYaz, guvenliAd } from "@/modules/dokuman/depo";
import { ayarlariOku, dosyaCozumle, mukerrerIsaretle, uygula } from "./service";
import { TUR_AD } from "./eslestirme";

import { KLASOR } from "./sabitler";

export async function excelYukle(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("saha:kilitli-duzenle", { projeId });
    const f = fd.get("dosya");
    if (!(f instanceof File) || f.size === 0) throw new IslemHatasi("Excel dosyası seçin.");
    if (!/\.xlsx$/i.test(f.name)) throw new IslemHatasi("Yalnızca .xlsx dosyaları okunabilir. Eski .xls dosyasını Excel'de açıp \"Farklı Kaydet → Excel Çalışma Kitabı (.xlsx)\" ile kaydedin.");
    if (f.size > 20 * 1024 * 1024) throw new IslemHatasi("Dosya 20 MB'den büyük olamaz.");
    const icerik = Buffer.from(await f.arrayBuffer());
    try { await dosyaCozumle(icerik); } catch { throw new IslemHatasi("Dosya okunamadı. Bozuk veya şifreli olabilir."); }
    const { anahtar, sha256 } = await dosyaYaz(projeId, icerik);
    const d = await prisma.dosya.create({ data: { projeId, klasor: KLASOR, ad: guvenliAd(f.name), mimeTipi: f.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", boyut: f.size, depolamaYolu: anahtar, sha256, yukleyenId: u.id, aciklama: "İçe aktarma için yüklendi" } });
    hedef = `/projeler/${projeId}/ice-aktar?dosya=${d.id}`;
  });
  if (hedef) redirect(hedef);
  return r;
}

export async function excelUygula(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("saha:kilitli-duzenle", { projeId });
    const dosya = await prisma.dosya.findFirst({ where: { id: uuid.parse(fd.get("dosya")), projeId, klasor: KLASOR } });
    if (!dosya) throw new IslemHatasi("Dosya bulunamadı.", "BULUNAMADI");
    const ayar = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
    const sayfalar = await dosyaCozumle(await dosyaOku(dosya.depolamaYolu), ayarlariOku((k) => fd.get(k)?.toString() ?? null), String(ayar?.varsayilanKdv ?? 20));
    await mukerrerIsaretle(projeId, sayfalar);
    const ozet = await uygula(projeId, sayfalar, u.id);
    await sahaGirisleriniStogaAktar(projeId); // aktarılan demir/bims şantiye deposuna girer
    if (ozet.length === 0) throw new IslemHatasi("Aktarılacak sayfa yok (hepsi \"atla\" seçili).");
    await prisma.dosya.update({ where: { id: dosya.id }, data: { aciklama: `İçe aktarıldı: ${ozet.map((o) => `${TUR_AD[o.tur]} ${o.eklenen}`).join(", ")}` } });
    await auditLog({ userId: u.id, varlik: "ExcelIceAktarma", varlikId: dosya.id, islem: "UYGULA", sonraki: ozet });
    for (const y of ["beton", "demir", "duvar"]) revalidatePath(`/projeler/${projeId}/${y}`);
    return ozet.map((o) => `${TUR_AD[o.tur]}: ${o.eklenen} kayıt eklendi${o.mukerrer ? `, ${o.mukerrer} mükerrer atlandı` : ""}${o.hatali ? `, ${o.hatali} hatalı satır atlandı` : ""}`).join(" · ");
  });
}
