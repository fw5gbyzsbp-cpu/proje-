import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Dosyalar yerel diskte tutulur (Docker'da kalıcı volume). İleride S3/MinIO adaptörü eklenebilir. */
export const DOSYA_DIZINI = path.resolve(process.env.DOSYA_DIZINI ?? path.join(process.cwd(), "depo"));
export const MAKS_DOSYA_MB = 50;

export const VARSAYILAN_KLASORLER = [
  "Teklif", "Sözleşme", "Ruhsat ve Resmi Yazışmalar", "Projeler (Çizimler)", "Hakediş", "Tutanaklar", "Fotoğraflar", "Diğer",
];

export async function dosyaYaz(alt: string, icerik: Buffer) {
  const anahtar = path.posix.join(alt, crypto.randomUUID());
  const tam = path.join(DOSYA_DIZINI, anahtar);
  await mkdir(path.dirname(tam), { recursive: true });
  await writeFile(tam, icerik);
  return { anahtar, sha256: createHash("sha256").update(icerik).digest("hex") };
}

export async function dosyaOku(anahtar: string) {
  const tam = path.resolve(DOSYA_DIZINI, anahtar);
  if (!tam.startsWith(DOSYA_DIZINI + path.sep)) throw new Error("Geçersiz dosya yolu");
  return readFile(tam);
}

/** Dosya adı: yol karakterlerini temizle */
export const guvenliAd = (ad: string) => ad.replace(/[/\\\0]/g, "_").replace(/^\.+/, "").slice(0, 200) || "dosya";
