import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { ublOku, UblHatasi } from "./ubl";

const xml = readFileSync(new URL("../../../tests/ornek/efatura-ornek.xml", import.meta.url), "utf8");

describe("ublOku", () => {
  it("başlık, taraflar ve tutarlar", () => {
    const f = ublOku(xml);
    expect(f.faturaNo).toBe("ABC2026000000457");
    expect(f.ettn).toBe("3F2504E0-4F89-41D3-9A0C-0305E82C3301");
    expect(f.tarih).toBe("2026-12-01");
    expect(f.vadeTarihi).toBe("2026-12-31");
    expect(f.satici).toMatchObject({ unvan: "Anadolu Yapı Malzemeleri Ltd. Şti.", vkn: "4567890123", vergiDairesi: "Pendik", telefon: "0216 555 10 20" });
    expect(f.alici.vkn).toBe("9876543210");
    expect([f.tutar, f.kdvTutari, f.tevkifatTutari, f.toplamTutar, f.odenecek]).toEqual(["53000", "10600", "80", "63600", "63520"]);
  });
  it("kalemler, birim kodu ve tevkifat oranı", () => {
    const [a, b] = ublOku(xml).kalemler;
    expect(a).toMatchObject({ tanim: "Bims blok 19'luk", birim: "ADET", miktar: "2500", birimFiyat: "20.4", tutar: "51000", kdvOrani: "20", tevkifatOrani: null });
    expect(b).toMatchObject({ tanim: "Nakliye hizmeti", birim: "SAAT", tevkifatOrani: "2/10" });
  });
  it("tek kalemli ve geçersiz dosyalar", () => {
    const tek = xml.replace(/<cac:InvoiceLine>\s*<cbc:ID>2[\s\S]*?<\/cac:InvoiceLine>/, "");
    expect(ublOku(tek).kalemler).toHaveLength(1);
    expect(() => ublOku("<html>")).toThrow(UblHatasi);
    expect(() => ublOku("<a><b>1</b></a>")).toThrow("e-Fatura");
  });
});
