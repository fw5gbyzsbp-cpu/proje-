"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, type EylemSonucu } from "@/lib/eylem";
import { metin, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { anahtarHash, yeniAnahtar } from "./anahtar";
import { API_KAPSAMLARI } from "./kaynaklar";

export async function apiAnahtariOlustur(_: EylemSonucu, fd: FormData): Promise<EylemSonucu & { anahtar?: string }> {
  let anahtar: string | undefined;
  const r = await eylem(async () => {
    const u = await islemYetkisi("ayar:yonet");
    const ad = metin("Anahtar adı").parse(fd.get("ad"));
    const yetkiler = fd.getAll("yetki").map(String).filter((y) => y in API_KAPSAMLARI);
    if (!yetkiler.length) throw new IslemHatasi("En az bir yetki seçin.");
    anahtar = yeniAnahtar();
    const k = await prisma.apiAnahtari.create({ data: { ad, yetkiler, anahtarHash: anahtarHash(anahtar), onEk: anahtar.slice(0, 12) } });
    await auditLog({ userId: u.id, varlik: "ApiAnahtari", varlikId: k.id, islem: "CREATE", sonraki: { ad, yetkiler } });
    revalidatePath("/yonetim/api");
    return `${ad} anahtarı oluşturuldu. Aşağıdaki anahtarı şimdi kopyalayın; bir daha gösterilmeyecek.`;
  });
  return { ...r, anahtar: r.ok ? anahtar : undefined };
}

export async function apiAnahtariIptal(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("ayar:yonet");
    const id = uuid.parse(fd.get("id"));
    const k = await prisma.apiAnahtari.update({ where: { id }, data: { iptal: new Date() } });
    await auditLog({ userId: u.id, varlik: "ApiAnahtari", varlikId: id, islem: "IPTAL" });
    revalidatePath("/yonetim/api");
    return `${k.ad} anahtarı iptal edildi.`;
  });
}
