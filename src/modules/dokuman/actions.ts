"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, type EylemSonucu } from "@/lib/eylem";
import { uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { dosyaYaz, guvenliAd, MAKS_DOSYA_MB } from "./depo";

export async function dokumanYukle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("dokuman:yonet", { projeId });
    const klasor = (fd.get("yeniKlasor")?.toString().trim() || fd.get("klasor")?.toString().trim() || "Genel").slice(0, 80);
    const aciklama = fd.get("aciklama")?.toString().trim() || null;
    const asamaId = fd.get("asamaId")?.toString() || null;
    const dosyalar = fd.getAll("dosya").filter((f): f is File => f instanceof File && f.size > 0);
    if (dosyalar.length === 0) throw new IslemHatasi("Yüklenecek dosya seçin.");
    for (const f of dosyalar) if (f.size > MAKS_DOSYA_MB * 1024 * 1024) throw new IslemHatasi(`${f.name}: ${MAKS_DOSYA_MB} MB sınırını aşıyor.`);

    let yeniSurum = 0;
    for (const f of dosyalar) {
      const ad = guvenliAd(f.name);
      const { anahtar, sha256 } = await dosyaYaz(projeId, Buffer.from(await f.arrayBuffer()));
      await prisma.$transaction(async (tx) => {
        // Aynı klasörde aynı adlı dosya → yeni sürüm
        const onceki = await tx.dosya.findFirst({ where: { projeId, klasor, ad, sonSurum: true, deletedAt: null } });
        if (onceki) {
          await tx.dosya.update({ where: { id: onceki.id }, data: { sonSurum: false } });
          yeniSurum++;
        }
        const d = await tx.dosya.create({
          data: { projeId, klasor, ad, mimeTipi: f.type || "application/octet-stream", boyut: f.size, depolamaYolu: anahtar, sha256, aciklama, asamaId, yukleyenId: u.id, surum: (onceki?.surum ?? 0) + 1 },
        });
        await auditLog({ userId: u.id, varlik: "Dosya", varlikId: d.id, islem: "YUKLE", sonraki: { ad, klasor, surum: d.surum } }, tx);
      });
    }
    revalidatePath(`/projeler/${projeId}`, "layout");
    return `${dosyalar.length} dosya yüklendi${yeniSurum ? ` (${yeniSurum} tanesi mevcut dosyanın yeni sürümü)` : ""}.`;
  });
}

export async function dokumanSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const d = await prisma.dosya.findUnique({ where: { id: uuid.parse(fd.get("id")) } });
    if (!d || !d.projeId || d.deletedAt) throw new IslemHatasi("Dosya bulunamadı.", "BULUNAMADI");
    const u = await islemYetkisi("dokuman:yonet", { projeId: d.projeId });
    await prisma.$transaction(async (tx) => {
      // Tüm sürümleriyle birlikte arşivle (fiziksel dosya denetim için saklanır)
      await tx.dosya.updateMany({ where: { projeId: d.projeId, klasor: d.klasor, ad: d.ad, deletedAt: null }, data: { deletedAt: new Date() } });
    });
    await auditLog({ userId: u.id, varlik: "Dosya", varlikId: d.id, islem: "DELETE", onceki: { ad: d.ad, klasor: d.klasor } });
    revalidatePath(`/projeler/${d.projeId}/dokumanlar`);
    return `"${d.ad}" silindi.`;
  });
}
