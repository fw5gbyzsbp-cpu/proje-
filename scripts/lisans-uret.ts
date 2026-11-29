/**
 * YALNIZCA BİZDE ÇALIŞIR — müşteriye verilmez.
 *
 *   npm run lisans:anahtar                         → keys/ altına anahtar çifti üretir (bir kez)
 *   npm run lisans:uret -- --musteri "ABC İnşaat" --kullanici 10 --oturum 5 --gun 365
 *                                                   → lisanslar/<musteri>.lic
 */
import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { lisansImzala } from "../src/modules/lisans/imza";

const KEYS = path.join(process.cwd(), "keys");
const arg = (ad: string, vars?: string) => {
  const i = process.argv.indexOf(`--${ad}`);
  return i > -1 ? process.argv[i + 1] : vars;
};

if (process.argv[2] === "anahtar") {
  if (existsSync(path.join(KEYS, "lisans_private.pem"))) {
    console.error("Anahtar zaten var. Üzerine yazılmadı (mevcut lisanslar geçersiz olurdu).");
    process.exit(1);
  }
  mkdirSync(KEYS, { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(path.join(KEYS, "lisans_private.pem"), privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  writeFileSync(path.join(KEYS, "lisans_public.pem"), publicKey.export({ type: "spki", format: "pem" }));
  console.log("✔ keys/lisans_private.pem (GİZLİ — yedekleyin, paylaşmayın)\n✔ keys/lisans_public.pem (uygulamaya gömülür)");
  process.exit(0);
}

const musteri = arg("musteri");
if (!musteri) {
  console.error('Kullanım: npm run lisans:uret -- --musteri "ABC İnşaat" --kullanici 10 --oturum 5 --gun 365');
  process.exit(1);
}
const gun = Number(arg("gun", "365"));
const bas = new Date();
const bit = new Date(bas.getTime() + gun * 86_400_000);
const lic = lisansImzala(
  {
    musteriUnvani: musteri,
    maxKullanici: Number(arg("kullanici", "10")),
    maxEszamanliOturum: Number(arg("oturum", "5")),
    moduller: (arg("moduller", "*") as string).split(","),
    baslangic: bas.toISOString(),
    bitis: bit.toISOString(),
  },
  readFileSync(path.join(KEYS, "lisans_private.pem"), "utf8"),
);
const cikti = arg("cikti") ?? path.join("lisanslar", `${musteri.replace(/[^\p{L}\p{N}]+/gu, "_")}.lic`);
mkdirSync(path.dirname(cikti), { recursive: true });
writeFileSync(cikti, lic);
console.log(`✔ Lisans üretildi: ${cikti}\n  ${musteri} · ${arg("kullanici", "10")} kullanıcı · ${arg("oturum", "5")} oturum · bitiş ${bit.toLocaleDateString("tr-TR")}`);
