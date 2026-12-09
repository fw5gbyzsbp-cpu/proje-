/**
 * Kurulum yardımcısı: veritabanında GEÇERLİ bir lisans yoksa verilen .lic dosyasını etkinleştirir.
 * (Yönetim → Lisans ekranından yüklemekle aynı işi yapar; tek kişilik deneme kurulumları için.)
 *   npx tsx scripts/lisans-kur.ts lisanslar/Demo_İnşaat.lic
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { lisansDogrula } from "../src/modules/lisans/imza";

const prisma = new PrismaClient();
const acik = readFileSync(path.join(process.cwd(), "keys", "lisans_public.pem"), "utf8");

async function main() {
  const dosya = process.argv[2];
  if (!dosya) throw new Error("Kullanım: npx tsx scripts/lisans-kur.ts <dosya.lic>");
  const mevcut = await prisma.license.findFirst({ where: { aktif: true }, orderBy: { yuklenmeTarihi: "desc" } });
  if (mevcut && lisansDogrula(mevcut.imzaliIcerik, acik).gecerli) {
    console.log("✔ Geçerli lisans zaten yüklü; dokunulmadı.");
    return;
  }
  const icerik = readFileSync(dosya, "utf8").trim();
  const s = lisansDogrula(icerik, acik);
  if (!s.gecerli) throw new Error(`Lisans doğrulanamadı: ${s.hata}`);
  const y = s.yuk;
  await prisma.$transaction([
    prisma.license.updateMany({ data: { aktif: false } }),
    prisma.license.upsert({
      where: { lisansAnahtari: y.lisansAnahtari },
      create: {
        lisansAnahtari: y.lisansAnahtari, musteriUnvani: y.musteriUnvani, maxKullanici: y.maxKullanici,
        maxEszamanliOturum: y.maxEszamanliOturum, moduller: y.moduller,
        baslangic: new Date(y.baslangic), bitis: new Date(y.bitis), imzaliIcerik: icerik,
      },
      update: { aktif: true, imzaliIcerik: icerik },
    }),
  ]);
  console.log(`✔ Lisans etkinleştirildi: ${y.musteriUnvani}`);
}
main().finally(() => prisma.$disconnect()).catch((e) => { console.error(e.message ?? e); process.exit(1); });
