import { hash, verify } from "@node-rs/argon2";

export const sifreHashle = (sifre: string) => hash(sifre, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const sifreDogrula = (hashDegeri: string, sifre: string) => verify(hashDegeri, sifre).catch(() => false);

export function sifreKurallari(sifre: string): string | null {
  if (sifre.length < 8) return "Şifre en az 8 karakter olmalı.";
  if (!/[0-9]/.test(sifre) || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(sifre)) return "Şifre harf ve rakam içermeli.";
  return null;
}
