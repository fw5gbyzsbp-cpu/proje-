import { describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { lisansDogrula, lisansImzala } from "./imza";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const ozel = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const acik = publicKey.export({ type: "spki", format: "pem" }).toString();

const yuk = {
  musteriUnvani: "Örnek İnşaat A.Ş.",
  maxKullanici: 10,
  maxEszamanliOturum: 5,
  moduller: ["*"],
  baslangic: "2026-01-01T00:00:00.000Z",
  bitis: "2027-01-01T00:00:00.000Z",
};

describe("lisans imzası", () => {
  it("geçerli lisansı doğrular", () => {
    const lic = lisansImzala(yuk, ozel);
    const r = lisansDogrula(lic, acik);
    expect(r.gecerli).toBe(true);
    if (r.gecerli) expect(r.yuk.maxEszamanliOturum).toBe(5);
  });

  it("kullanıcı sayısı elle değiştirilirse reddeder", () => {
    const lic = lisansImzala(yuk, ozel);
    const [on, govde, imza] = lic.split(".");
    const json = JSON.parse(Buffer.from(govde, "base64url").toString());
    json.maxKullanici = 50;
    const sahte = [on, Buffer.from(JSON.stringify(json)).toString("base64url"), imza].join(".");
    const r = lisansDogrula(sahte, acik);
    expect(r.gecerli).toBe(false);
  });

  it("başka anahtarla imzalanmış lisansı reddeder", () => {
    const baska = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(lisansDogrula(lisansImzala(yuk, baska), acik).gecerli).toBe(false);
  });
});
