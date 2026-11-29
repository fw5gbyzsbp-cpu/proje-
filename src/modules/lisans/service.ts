import "server-only";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { lisansDogrula, type LisansYuku } from "./imza";

export type LisansDurumKodu = "YOK" | "GECERSIZ" | "BASLAMADI" | "SURESI_DOLMUS" | "GECERLI";

export interface LisansDurumu {
  kod: LisansDurumKodu;
  mesaj: string;
  yuk?: LisansYuku;
  /** false → sistem salt okunur */
  yazilabilir: boolean;
  kalanGun?: number;
}

function acikAnahtar(): string {
  const env = process.env.LISANS_PUBLIC_KEY;
  if (env) return env.replace(/\\n/g, "\n");
  const dosya = path.join(process.cwd(), "keys", "lisans_public.pem");
  if (existsSync(dosya)) return readFileSync(dosya, "utf8");
  throw new Error("Lisans açık anahtarı bulunamadı (LISANS_PUBLIC_KEY veya keys/lisans_public.pem).");
}

let onbellek: { zaman: number; durum: LisansDurumu } | null = null;

export function lisansOnbellekTemizle() {
  onbellek = null;
}

export async function lisansDurumu(): Promise<LisansDurumu> {
  if (onbellek && Date.now() - onbellek.zaman < 60_000) return onbellek.durum;
  const durum = await hesapla();
  onbellek = { zaman: Date.now(), durum };
  return durum;
}

async function hesapla(): Promise<LisansDurumu> {
  const kayit = await prisma.license.findFirst({ where: { aktif: true }, orderBy: { yuklenmeTarihi: "desc" } });
  if (!kayit) return { kod: "YOK", mesaj: "Lisans yüklenmemiş.", yazilabilir: false };

  // Değerler veritabanı sütunlarından DEĞİL, imzalı içerikten okunur.
  const sonuc = lisansDogrula(kayit.imzaliIcerik, acikAnahtar());
  if (!sonuc.gecerli) return { kod: "GECERSIZ", mesaj: sonuc.hata, yazilabilir: false };

  const simdi = Date.now();
  const bas = Date.parse(sonuc.yuk.baslangic);
  const bit = Date.parse(sonuc.yuk.bitis);
  const kalanGun = Math.ceil((bit - simdi) / 86_400_000);
  if (simdi < bas) return { kod: "BASLAMADI", mesaj: "Lisans başlangıç tarihi gelmedi.", yuk: sonuc.yuk, yazilabilir: false };
  if (simdi > bit)
    return { kod: "SURESI_DOLMUS", mesaj: "Lisans süresi doldu. Sistem salt okunur modda.", yuk: sonuc.yuk, yazilabilir: false, kalanGun };
  return { kod: "GECERLI", mesaj: "Lisans geçerli.", yuk: sonuc.yuk, yazilabilir: true, kalanGun };
}

export async function lisansYukle(icerik: string) {
  const sonuc = lisansDogrula(icerik, acikAnahtar());
  if (!sonuc.gecerli) return { ok: false as const, hata: sonuc.hata };
  const y = sonuc.yuk;
  await prisma.$transaction([
    prisma.license.updateMany({ data: { aktif: false } }),
    prisma.license.upsert({
      where: { lisansAnahtari: y.lisansAnahtari },
      create: {
        lisansAnahtari: y.lisansAnahtari,
        musteriUnvani: y.musteriUnvani,
        maxKullanici: y.maxKullanici,
        maxEszamanliOturum: y.maxEszamanliOturum,
        moduller: y.moduller,
        baslangic: new Date(y.baslangic),
        bitis: new Date(y.bitis),
        imzaliIcerik: icerik.trim(),
      },
      update: { aktif: true, imzaliIcerik: icerik.trim() },
    }),
  ]);
  lisansOnbellekTemizle();
  return { ok: true as const, yuk: y };
}
