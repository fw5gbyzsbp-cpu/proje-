import { createPrivateKey, createPublicKey, sign, verify, randomUUID } from "node:crypto";
import { z } from "zod";

/**
 * Lisans biçimi:  INSERP1.<base64url(JSON yük)>.<base64url(Ed25519 imza)>
 * Özel anahtar YALNIZCA bizde durur (scripts/lisans-uret.ts). Uygulama sadece
 * açık anahtarla doğrular; müşteri içeriği değiştirirse imza bozulur.
 */
export const LISANS_ONEKI = "INSERP1";

export const lisansYukSema = z.object({
  lisansAnahtari: z.string().min(8),
  musteriUnvani: z.string().min(1),
  maxKullanici: z.number().int().positive(),
  maxEszamanliOturum: z.number().int().positive(),
  moduller: z.array(z.string()),
  baslangic: z.string().datetime(),
  bitis: z.string().datetime(),
});

export type LisansYuku = z.infer<typeof lisansYukSema>;

const b64u = (b: Buffer) => b.toString("base64url");

export function lisansImzala(yuk: Omit<LisansYuku, "lisansAnahtari"> & { lisansAnahtari?: string }, ozelAnahtarPem: string): string {
  const tam: LisansYuku = lisansYukSema.parse({ ...yuk, lisansAnahtari: yuk.lisansAnahtari ?? randomUUID() });
  const govde = Buffer.from(JSON.stringify(tam), "utf8");
  const imza = sign(null, govde, createPrivateKey(ozelAnahtarPem));
  return `${LISANS_ONEKI}.${b64u(govde)}.${b64u(imza)}`;
}

export type DogrulamaSonucu =
  | { gecerli: true; yuk: LisansYuku }
  | { gecerli: false; hata: string };

export function lisansDogrula(lisans: string, acikAnahtarPem: string): DogrulamaSonucu {
  const parcalar = lisans.trim().split(".");
  if (parcalar.length !== 3 || parcalar[0] !== LISANS_ONEKI) return { gecerli: false, hata: "Lisans biçimi tanınmadı." };
  try {
    const govde = Buffer.from(parcalar[1], "base64url");
    const imza = Buffer.from(parcalar[2], "base64url");
    const ok = verify(null, govde, createPublicKey(acikAnahtarPem), imza);
    if (!ok) return { gecerli: false, hata: "Lisans imzası geçersiz (dosya değiştirilmiş olabilir)." };
    const yuk = lisansYukSema.parse(JSON.parse(govde.toString("utf8")));
    return { gecerli: true, yuk };
  } catch {
    return { gecerli: false, hata: "Lisans okunamadı." };
  }
}
